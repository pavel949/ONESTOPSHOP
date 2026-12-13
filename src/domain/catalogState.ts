import { createContext } from 'react';
export const CatalogState = createContext<'loading' | 'error' | 'ready'>(
  'ready',
);
