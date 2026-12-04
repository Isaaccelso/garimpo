import { test } from "node:test";
import assert from "node:assert/strict";
import { linkInstagram } from "../src/lib/instagram.ts";

const casos = [
  [
    "@andrearias_sp",
    "https://www.instagram.com/andrearias_sp/"
  ],
  [
    "andrearias_sp",
    "https://www.instagram.com/andrearias_sp/"
  ],
  [
    "  @loja.oficial  ",
    "https://www.instagram.com/loja.oficial/"
  ],
  [
    "https://www.instagram.com/andrearias_sp/?igsh=abc",
    "https://www.instagram.com/andrearias_sp/"
  ],
  [
    "instagram.com/andrearias_sp",
    "https://www.instagram.com/andrearias_sp/"
  ],
  [
    "http://m.instagram.com/andrearias_sp/#bio",
    "https://www.instagram.com/andrearias_sp/"
  ],
  [
    null,
    null
  ],
  [
    "",
    null
  ],
  [
    "@",
    null
  ],
  [
    "   ",
    null
  ],
  [
    "https://example.com/andrearias_sp",
    null
  ],
  [
    "https://instagram.com.evil.example/andrearias_sp",
    null
  ],
  [
    "javascript:alert(1)",
    null
  ],
  [
    "https://instagram.com/p/123",
    null
  ],
  [
    "https://instagram.com/..",
    null
  ],
  [
    "instagram.com",
    null
  ],
  [
    "@nome com espaço",
    null
  ]
];

for (const [entrada, esperado] of casos) {
  test(`linkInstagram: ${JSON.stringify(entrada)}`, () => {
    assert.equal(linkInstagram(entrada), esperado);
  });
}
