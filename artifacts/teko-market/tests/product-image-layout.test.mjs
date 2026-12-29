import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  boundedProductImageAspectRatio,
  getProductImageGallery,
  getProductImageAspectRatio,
  getProductImageFrameHeight,
  MAX_PRODUCT_IMAGE_ASPECT_RATIO,
  MIN_PRODUCT_IMAGE_ASPECT_RATIO,
} from '../src/productImageLayout.mjs';

const productScreen = readFileSync(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8');
const sponsored = readFileSync(new URL('../src/components/SponsoredShopsSection.js', import.meta.url), 'utf8');

test('product images preserve normal proportions and bound extreme shapes', () => {
  assert.equal(boundedProductImageAspectRatio(900, 900), 1);
  assert.equal(boundedProductImageAspectRatio(1600, 900), 1600 / 900);
  assert.equal(boundedProductImageAspectRatio(1600, 500), MAX_PRODUCT_IMAGE_ASPECT_RATIO);
  assert.equal(boundedProductImageAspectRatio(500, 1600), MIN_PRODUCT_IMAGE_ASPECT_RATIO);
  assert.equal(boundedProductImageAspectRatio(0, 500), null);
});

test('saved image dimensions select a bounded ratio for each product photo', () => {
  const product = { imageDimensions: [{ width: 1200, height: 800 }, { width: 600, height: 900 }] };
  assert.equal(getProductImageAspectRatio(product, 0), 1.5);
  assert.equal(getProductImageAspectRatio(product, 1), MIN_PRODUCT_IMAGE_ASPECT_RATIO);
  assert.equal(getProductImageAspectRatio(product, 2), null);
  assert.equal(getProductImageFrameHeight(400, 1), 380);
});

test('product detail gallery starts with the same normalized image source as product cards', () => {
  const product = {
    images: ['https://cdn.example.test/current.jpg', 'https://cdn.example.test/extra.jpg'],
    image: 'https://cdn.example.test/current.jpg',
    gallery: ['file:///stale-image.jpg', 'https://cdn.example.test/extra.jpg'],
  };
  assert.deepEqual(getProductImageGallery(product), [
    'https://cdn.example.test/current.jpg',
    'https://cdn.example.test/extra.jpg',
    'file:///stale-image.jpg',
  ]);
  assert.deepEqual(getProductImageGallery({
    image: 'https://cdn.example.test/main.jpg',
    gallery: ['https://cdn.example.test/old.jpg'],
  }), ['https://cdn.example.test/main.jpg', 'https://cdn.example.test/old.jpg']);
});

test('buyer product gallery and sponsored home cards show full images in bounded frames', () => {
  assert.match(productScreen, /resizeMode="contain"/);
  assert.match(productScreen, /getProductImageFrameHeight\(width, aspectRatio/);
  assert.match(sponsored, /getProductImageAspectRatio\(product\) \|\| 1/);
  assert.match(sponsored, /resizeMode="contain"/);
});

test('Android keeps the main product image mounted in the horizontal gallery', () => {
  const galleryStart = productScreen.indexOf('<FlatList');
  const galleryProps = productScreen.slice(galleryStart, productScreen.indexOf('renderItem=', galleryStart));
  assert.match(galleryProps, /horizontal/);
  assert.match(galleryProps, /removeClippedSubviews=\{false\}/);
});
