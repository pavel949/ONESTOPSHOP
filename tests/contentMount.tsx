import React from 'react';
import { createRoot } from 'react-dom/client';
import ConfirmHost from '../src/components/ConfirmDialog';
import ContentDesk from '../src/components/ContentDesk';
import '../src/index.css';
export const mount = () => createRoot(document.querySelector('#staff-test')!).render(<><ConfirmHost /><ContentDesk /></>);
