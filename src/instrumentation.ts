import type { Instrumentation } from 'next';
import { requestFailure } from '@/features/ops/telemetry';

export const onRequestError: Instrumentation.onRequestError = () => {
  // Framework errors and request context can contain tokens, answers, or PII.
  requestFailure();
};
