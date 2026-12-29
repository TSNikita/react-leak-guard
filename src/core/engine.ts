import { LeakBuffer } from './buffer';
import type {
  ComponentState,
  LeakGuardMode,
  LeakRecord,
  LeakReport,
  TrackedOperation,
} from './types';
import { isServer } from './environment';

export class LeakGuardEngine {
  private registry = new WeakMap<object, ComponentState>();
  private buffer: LeakBuffer;
  private currentMode: LeakGuardMode;
  public strict: boolean;
  public disableInProduction: boolean;
  public isTesting: boolean;

  private pendingWarnings = new Map<object, ReturnType<typeof setTimeout>>();

  constructor(
    mode: LeakGuardMode = 'production',
    strict: boolean = false,
    disableInProduction: boolean = false,
  ) {
    this.currentMode = mode;
    this.strict = strict;
    this.disableInProduction = disableInProduction;
    this.isTesting = false;
    this.buffer = new LeakBuffer(this.mode, 1000);
  }

  public get mode(): LeakGuardMode {
    return this.currentMode;
  }

  /** Configure before mounting hooks, especially when disableInProduction is enabled. */
  public setMode(mode: LeakGuardMode): void {
    if (mode !== 'development' && mode !== 'production') {
      throw new TypeError('LeakGuard mode must be development or production');
    }
    this.currentMode = mode;
    this.buffer.setMode(mode);
  }

  // Методы для включения/выключения режима тестирования
  public setTestingMode(enabled: boolean): void {
    this.isTesting = enabled;
    if (enabled) {
      this.registry = new WeakMap(); // Очищаем реестр для чистоты
      this.pendingWarnings.clear();
    }
  }

  public register(component: object, componentName?: string): void {
    if (isServer || this.isTesting) return;

    if (this.pendingWarnings.has(component)) {
      clearTimeout(this.pendingWarnings.get(component)!);
      this.pendingWarnings.delete(component);
    }

    this.registry.set(component, {
      isMounted: true,
      operations: new Map(),
      leakCount: 0,
      name: componentName,
    });
  }

  public unregister(component: object): void {
    if (isServer || this.isTesting) return;

    const state = this.registry.get(component);
    if (state) {
      state.isMounted = false;
      state.operations.forEach((op) => {
        try {
          if (op.cleanup) op.cleanup();
        } catch (error) {
          console.error('[LeakGuard] Resource cleanup failed:', error);
        }
      });
      state.operations.clear();
    }
  }

  public isMounted(component: object): boolean {
    if (isServer || this.isTesting) return true;
    return this.registry.get(component)?.isMounted ?? false;
  }

  public trackOperation(component: object, operation: TrackedOperation): string | undefined {
    if (isServer || this.isTesting) return undefined;

    const state = this.registry.get(component);
    if (state && state.isMounted) {
      const opId = `${operation.type}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      operation.id = opId;
      state.operations.set(opId, operation);
      return opId;
    } else {
      if (operation.cleanup) operation.cleanup();
      return undefined;
    }
  }

  public untrackOperation(component: object, opId: string): void {
    if (isServer || this.isTesting) return;
    const state = this.registry.get(component);
    if (state) state.operations.delete(opId);
  }

  public createSafeSetter<T>(
    component: object,
    originalSetter: (value: T | ((prev: T) => T)) => void,
    componentName: string,
    allowPostUnmount: boolean = false,
  ): (value: T | ((prev: T) => T)) => void {
    // В режиме тестирования или на сервере возвращаем нативный setter без проверок
    if (isServer || this.isTesting) {
      return originalSetter;
    }

    return (value: T | ((prev: T) => T)) => {
      if (!this.isMounted(component)) {
        if (allowPostUnmount) {
          originalSetter(value);
          return;
        }

        const leakRecord: LeakRecord = {
          component: componentName,
          operation: 'setState',
          stack: this.mode === 'development' ? new Error().stack || '' : '',
          timestamp: Date.now(),
        };

        this.buffer.record(leakRecord);

        if (this.mode === 'development') {
          const message =
            `[LeakGuard] 🚨 BLOCKED setState on unmounted component "${componentName}".\n` +
            `This indicates a potential memory leak. Stack:\n${leakRecord.stack}`;

          if (this.strict) {
            console.error(message);
          } else {
            const timer = setTimeout(() => {
              console.warn(message);
              this.pendingWarnings.delete(component);
            }, 0);
            this.pendingWarnings.set(component, timer);
          }
        }
        return;
      }
      originalSetter(value);
    };
  }

  public getReport(): LeakReport {
    return this.buffer.getReport();
  }
}

const nodeEnv = typeof process !== 'undefined' ? process.env.NODE_ENV : undefined;

export const globalEngine = new LeakGuardEngine(
  nodeEnv === 'test' || nodeEnv === 'development' ? 'development' : 'production',
  false,
  false,
);
