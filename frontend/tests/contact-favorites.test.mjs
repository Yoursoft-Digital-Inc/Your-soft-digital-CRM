// Contacts: favourites survive a reload; the date column says what it is (last update).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const page = readFileSync(new URL('../src/pages/ClientContactList.tsx', import.meta.url), 'utf8');

test('favourites are read from and written to per-employee storage', () => {
  assert.doesNotMatch(page, /isFavorite: false,/);
  assert.match(page, /isFavorite: favoriteIds\.has\(String\(c\.id\)\)/);
  assert.match(page, /zodo:contact-favorites:\$\{getStoredEmployee\(\)\?\.id \|\| "me"\}/);
  assert.match(page, /writeFavoriteContactIds\(favoriteIds\);/);
});

test('the column is labelled as the last update, not a contact event', () => {
  assert.match(page, /\{ key: "lastContacted", label: "Last updated"/);
  assert.doesNotMatch(page, /Last contact \{getRelativeTime/);
});
