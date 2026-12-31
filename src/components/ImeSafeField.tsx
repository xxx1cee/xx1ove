import { useEffect, useRef, useState } from 'react';

interface BaseImeProps {
  value: string;
  onCommit: (nextValue: string) => void;
  debounceMs?: number;
  placeholder?: string;
  className?: string;
  'aria-label'?: string;
}

interface ImeSafeInputProps extends BaseImeProps {
  maxLength?: number;
}

interface ImeSafeTextareaProps extends BaseImeProps {
  rows?: number;
}

function useImeSafeValue(
  externalValue: string,
  onCommit: (nextValue: string) => void,
  debounceMs: number,
) {
  const [localValue, setLocalValue] = useState(externalValue);
  const isComposingRef = useRef(false);
  const isFocusedRef = useRef(false);
  const latestLocalRef = useRef(localValue);
  const lastCommittedRef = useRef(externalValue);
  const timerRef = useRef<number | null>(null);
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  // 仅在失焦且外部值发生实质变化时同步，绝不在用户打字或 IME 组字期间覆盖输入框
  useEffect(() => {
    if (!isFocusedRef.current && externalValue !== latestLocalRef.current) {
      setLocalValue(externalValue);
      latestLocalRef.current = externalValue;
      lastCommittedRef.current = externalValue;
    }
  }, [externalValue]);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const flushCommit = (val: string) => {
    clearTimer();
    if (val !== lastCommittedRef.current) {
      lastCommittedRef.current = val;
      onCommitRef.current(val);
    }
  };

  const scheduleCommit = (val: string) => {
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (!isComposingRef.current && val !== lastCommittedRef.current) {
        lastCommittedRef.current = val;
        onCommitRef.current(val);
      }
    }, debounceMs);
  };

  useEffect(() => {
    return () => {
      clearTimer();
      // 组件卸载前若仍有未落盘的已提交文本，立即保存避免丢字
      if (!isComposingRef.current && latestLocalRef.current !== lastCommittedRef.current) {
        lastCommittedRef.current = latestLocalRef.current;
        onCommitRef.current(latestLocalRef.current);
      }
    };
  }, []);

  return {
    localValue,
    handleFocus: () => {
      isFocusedRef.current = true;
    },
    handleBlur: () => {
      isFocusedRef.current = false;
      isComposingRef.current = false;
      flushCommit(latestLocalRef.current);
    },
    handleCompositionStart: () => {
      isComposingRef.current = true;
      clearTimer();
    },
    handleCompositionEnd: (val: string) => {
      isComposingRef.current = false;
      setLocalValue(val);
      latestLocalRef.current = val;
      scheduleCommit(val);
    },
    handleChange: (val: string) => {
      setLocalValue(val);
      latestLocalRef.current = val;
      if (!isComposingRef.current) {
        scheduleCommit(val);
      }
    },
  };
}

export function ImeSafeInput({
  value,
  onCommit,
  debounceMs = 280,
  placeholder,
  className,
  maxLength,
  'aria-label': ariaLabel,
}: ImeSafeInputProps) {
  const ime = useImeSafeValue(value, onCommit, debounceMs);

  return (
    <input
      type="text"
      value={ime.localValue}
      maxLength={maxLength}
      placeholder={placeholder}
      className={className}
      aria-label={ariaLabel}
      onFocus={ime.handleFocus}
      onBlur={ime.handleBlur}
      onCompositionStart={ime.handleCompositionStart}
      onCompositionEnd={(e) => ime.handleCompositionEnd(e.currentTarget.value)}
      onChange={(e) => ime.handleChange(e.target.value)}
    />
  );
}

export function ImeSafeTextarea({
  value,
  onCommit,
  debounceMs = 300,
  rows = 2,
  placeholder,
  className,
  'aria-label': ariaLabel,
}: ImeSafeTextareaProps) {
  const ime = useImeSafeValue(value, onCommit, debounceMs);

  return (
    <textarea
      rows={rows}
      value={ime.localValue}
      placeholder={placeholder}
      className={className}
      aria-label={ariaLabel}
      onFocus={ime.handleFocus}
      onBlur={ime.handleBlur}
      onCompositionStart={ime.handleCompositionStart}
      onCompositionEnd={(e) => ime.handleCompositionEnd(e.currentTarget.value)}
      onChange={(e) => ime.handleChange(e.target.value)}
    />
  );
}
