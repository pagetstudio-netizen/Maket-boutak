import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const home = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');

test('client home keeps its menu, search and account button outside the scrolling content', () => {
  const fixedHeaderIndex = home.indexOf('<View style={s.fixedHeader}>');
  const scrollViewIndex = home.indexOf('<ScrollView');
  const menuIndex = home.indexOf('accessibilityLabel="Ouvrir le menu"');
  const searchIndex = home.indexOf('placeholder="Que cherchez-vous ?"');
  const accountButtonIndex = home.indexOf('<AccountAvatarButton user={user}');

  assert.ok(fixedHeaderIndex >= 0 && fixedHeaderIndex < scrollViewIndex);
  assert.ok(menuIndex > fixedHeaderIndex && menuIndex < scrollViewIndex);
  assert.ok(searchIndex > fixedHeaderIndex && searchIndex < scrollViewIndex);
  assert.ok(accountButtonIndex > fixedHeaderIndex && accountButtonIndex < scrollViewIndex);
  assert.match(home, /fixedHeader: \{[^}]*backgroundColor: colors\.canvas[^}]*borderBottomWidth/);
});
