import { createContext, useContext } from 'react';

export const RunIdContext = createContext('manual');

export function useRunId() {
  return useContext(RunIdContext);
}
