import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  generatedProductFieldPatch,
  TEKO_AI_GENERATION_MODES,
  tekoAiProductErrorMessage,
} from '../src/tekoAiProductGeneration.mjs';

test('generates a bounded title and description when both fields are requested', () => {
  const patch = generatedProductFieldPatch(TEKO_AI_GENERATION_MODES.nameAndDescription, {
    name: ` ${'N'.repeat(90)} `,
    description: ` ${'D'.repeat(1_300)} `,
  });
  assert.equal(patch.name.length, 70);
  assert.equal(patch.description.length, 1_200);
});

test('description-only generation returns no title field to overwrite the seller title', () => {
  const existingName = 'Titre exact du vendeur';
  const patch = generatedProductFieldPatch(TEKO_AI_GENERATION_MODES.description, {
    name: 'Titre inventé par le modèle',
    description: 'Description corrigée et concise.',
  });
  assert.deepEqual(patch, { description: 'Description corrigée et concise.' });
  assert.equal(existingName, 'Titre exact du vendeur');
  assert.equal(Object.hasOwn(patch, 'name'), false);
});

test('shows the required quota message and keeps errors understandable', () => {
  assert.equal(
    tekoAiProductErrorMessage({ code: 'TEKO_AI_QUOTA_REACHED' }),
    'Le service TEKO AI a temporairement atteint sa limite gratuite. Veuillez réessayer plus tard.',
  );
  assert.match(
    tekoAiProductErrorMessage({ code: 'TEKO_AI_NOT_CONFIGURED' }),
    /GEMINI_API_KEY[\s\S]*Node\.js sur Plesk[\s\S]*redémarrez l’API/,
  );
  assert.match(
    tekoAiProductErrorMessage({ code: 'TEKO_AI_TIMEOUT' }),
    /Vérifiez votre connexion/,
  );
});

test('keeps AI optional on the existing product form and shows the agreed prompt', () => {
  const form = readFileSync(new URL('../src/screens/SellerProductScreens.js', import.meta.url), 'utf8');
  const dialog = readFileSync(new URL('../src/screens/TekoAiProductDialog.js', import.meta.url), 'utf8');
  assert.match(form, /useState\(false\);\s*\n\s*const \[aiDialogStep/);
  assert.match(form, /addProduct\(next(?:, \{[^}]+\})?\)/);
  assert.match(form, /teko-ai-generate-name/);
  assert.match(form, /teko-ai-generate-description/);
  assert.match(dialog, /Souhaitez-vous ajouter d'autres informations pour améliorer la génération de votre fiche produit \?/);
  assert.match(dialog, /Non, générer à partir de ma photo/);
  assert.match(dialog, /Annuler/);
});
