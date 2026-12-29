import { createContext, useContext } from 'react';
import { PAPER, type PaperFormsFile } from './forms';

/**
 * The forms the paper world prints: `<PaperForms.Provider value={formsFromConfig(config.paperForms)}>`. Without a provider
 * it is the example file. A three.js canvas does not see providers outside it: PaperTransition hands them on by itself,
 * for OfficeSet and the flat lays the provider has to stand inside the canvas.
 */
export const PaperForms = createContext<PaperFormsFile>(PAPER);
export const usePaperForms = (): PaperFormsFile => useContext(PaperForms);
