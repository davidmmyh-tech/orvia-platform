import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom does not scroll; CountryPicker keeps the active option in view with these.
Element.prototype.scrollIntoView ??= function () {};
Element.prototype.scrollTo ??= function () {};

// jsdom has no ResizeObserver; Radix (slider) measures with it.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

afterEach(() => cleanup());
