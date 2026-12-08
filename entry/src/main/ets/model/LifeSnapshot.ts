import { verifyLifeEngine } from './LifeEngine.ts';
import { verifyDelegations } from './Delegations.ts';
import type { LifeBook } from './Journal';
import { storedLife } from './LifeContracts.ts';
import type { LifeStoredState } from './LifeContracts.ts';

interface LifeDiskHeader { format?: number; version?: number }

function verifyBook(b: LifeBook): void {
  if (!b || b.version !== 1 || !Array.isArray(b.rooms) || !Array.isArray(b.drawers) || !Array.isArray(b.notes) ||
    !Array.isArray(b.tasks) || !Array.isArray(b.traces) || !Array.isArray(b.answers) || !Array.isArray(b.budgets)) {
    throw new Error('不支持的手帐格式');
  }
}

// Pure decoder: this does not write or reset an existing file, including unsupported versions.
export function decodeLifeState(raw: string): LifeStoredState {
  const header = JSON.parse(raw) as LifeDiskHeader;
  if (header?.format === 2) {
    const state = header as LifeStoredState;
    verifyBook(state.book);
    if (!Array.isArray(state.audit) || !Array.isArray(state.grants) || !Array.isArray(state.events)) {
      throw new Error('不支持的手帐格式');
    }
    if (state.delegations !== undefined) verifyDelegations(state.delegations);
    if (state.lifeEngine !== undefined) verifyLifeEngine(state.lifeEngine);
    return state;
  }
  if (header?.format !== undefined || header?.version !== 1) throw new Error('不支持的手帐格式');
  const book = header as LifeBook;
  verifyBook(book);
  return storedLife(book);
}
