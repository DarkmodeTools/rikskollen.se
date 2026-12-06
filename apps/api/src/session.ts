import { AsyncLocalStorage } from 'node:async_hooks';
import { DEFAULT_SESSION, type Session } from '@rikskollen/shared-types';
export const sessionScope = new AsyncLocalStorage<Session>();
export const readSession = () => sessionScope.getStore() ?? DEFAULT_SESSION;
