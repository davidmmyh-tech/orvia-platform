import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom has no ResizeObserver; Radix (checkbox, select) measures with it.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// jsdom does not scroll; CountryPicker keeps the active option in view with these.
Element.prototype.scrollIntoView ??= function () {};
Element.prototype.scrollTo ??= function () {};

afterEach(() => cleanup());
