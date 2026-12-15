import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

// jsdom has no EventSource; the live board only needs a stand-in.
class FakeEventSource {
  constructor(url) { this.url = url; FakeEventSource.instances.push(this); this.listeners = {}; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  emit(type, data = '{}') { (this.listeners[type] || []).forEach((fn) => fn({ data })); }
  close() { this.closed = true; }
}
FakeEventSource.instances = [];
globalThis.EventSource = FakeEventSource;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  FakeEventSource.instances = [];
});
