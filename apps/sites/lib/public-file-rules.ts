/**
 * What may be asked of the storage's public folder (docs/features/sites/pictures.md). Each part of
 * a copy's address is checked against the only shapes the worker writes, so no address leaves the
 * folder or names anything else in it. Pure.
 */
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const VERSION = /^[a-z0-9]{1,12}(?:-[0-9a-f]{6})?$/;
const NAME = /^(?:\d{1,5}\.webp|icon-\d{1,4}\.png|share\.jpg)$/;

export const isCopyAddress = (storeId: string, fileId: string, version: string, name: string): boolean => ID.test(storeId) && ID.test(fileId) && VERSION.test(version) && NAME.test(name);

export const typeOfCopy = (name: string): string => (name.endsWith(".webp") ? "image/webp" : name.endsWith(".png") ? "image/png" : "image/jpeg");
