import { sudara } from './sudara';

// Public editorial routes only. Never infer live inventory from a sales kit.
export const developments = [sudara];
export const editorialDevelopment = (id?: string | null) =>
  developments.find(item => item.id === id);
