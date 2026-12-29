'use client';
import { useLeakGuard, useSafeState, useSafeTimeout } from 'react-leak-guard';
import { useCallback } from 'react';
export default function Client() { const guard = useLeakGuard('NextCheck'); const [value, setValue] = useSafeState(guard, 'NextCheck', 0); const callback = useCallback(() => setValue(1), [setValue]); useSafeTimeout(guard, callback, 100); return <p>Value: {value}</p>; }
