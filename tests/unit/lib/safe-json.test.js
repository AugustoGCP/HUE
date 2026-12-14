/**
 * Testes unitários — Serializador seguro para <script> (lib/safe-json.js)
 *
 * Contexto: views EJS embutem dados do servidor dentro de <script> via interpolação.
 * JSON.stringify NÃO escapa `<`, `>`, `&`, U+2028 e U+2029 — então um dado contendo
 * `</script>` encerra a tag e injeta script (XSS armazenado). A função safeJsonForScript
 * produz um JSON seguro para embutir em <script>.
 *
 * Contrato:
 *  - Escapa `<`→<, `>`→>, `&`→&, U+2028→ , U+2029→
 *  - Saída NUNCA contém `</script` (em qualquer caixa) nem `<!--`
 *  - Round-trip: JSON.parse(safeJsonForScript(v)) é profundamente igual a v
 *  - undefined → 'null'
 */

const { safeJsonForScript } = require('../../../lib/safe-json')

describe('safeJsonForScript — escape de caracteres perigosos', () => {
  test('1. string com </script><script>alert(1)</script> — sem </script> literal, com \\u003c e round-trip', () => {
    const original = '</script><script>alert(1)</script>'
    const out = safeJsonForScript(original)

    expect(out.includes('</script>')).toBe(false)
    expect(out.includes('</script')).toBe(false)
    expect(out).toMatch(/\\u003c/)
    expect(JSON.parse(out)).toBe(original)
  })

  test('2. objeto { nome: "</script>" } — sem </script> literal e round-trip igual', () => {
    const obj = { nome: '</script>' }
    const out = safeJsonForScript(obj)

    expect(out.includes('</script>')).toBe(false)
    expect(JSON.parse(out)).toEqual(obj)
  })

  test('3. caracteres & < > viram \\u0026 \\u003c \\u003e', () => {
    const out = safeJsonForScript('a & b < c > d')

    expect(out).toContain('\\u0026')
    expect(out).toContain('\\u003c')
    expect(out).toContain('\\u003e')
    expect(out.includes('&')).toBe(false)
    expect(out.includes('<')).toBe(false)
    expect(out.includes('>')).toBe(false)
    expect(JSON.parse(out)).toBe('a & b < c > d')
  })

  test('4. U+2028 e U+2029 são escapados (não ficam crus)', () => {
    const original = 'linha1 linha2 fim'
    const out = safeJsonForScript(original)

    expect(out).toContain('\\u2028')
    expect(out).toContain('\\u2029')
    expect(out.includes(' ')).toBe(false)
    expect(out.includes(' ')).toBe(false)
    expect(JSON.parse(out)).toBe(original)
  })

  test('nunca contém a subsequência </script em nenhuma caixa', () => {
    const casos = ['</script', '</SCRIPT>', '</ScRiPt>', 'x</script y', '<!-- comentário -->']
    for (const c of casos) {
      const out = safeJsonForScript(c)
      expect(/<\/script/i.test(out)).toBe(false)
      expect(out.includes('<!--')).toBe(false)
    }
  })
})

describe('safeJsonForScript — valores sem caracteres especiais (round-trip)', () => {
  test('5. objeto simples { a: 1, b: "ok" } — round-trip e igual a JSON.parse(JSON.stringify)', () => {
    const v = { a: 1, b: 'ok' }
    const out = safeJsonForScript(v)

    expect(JSON.parse(out)).toEqual(v)
    expect(JSON.parse(out)).toEqual(JSON.parse(JSON.stringify(v)))
  })

  test('6. array [{ id: 1, nome: "x" }] — round-trip', () => {
    const v = [{ id: 1, nome: 'x' }]
    const out = safeJsonForScript(v)

    expect(JSON.parse(out)).toEqual(v)
  })

  test('8. número 42 e boolean true — round-trip', () => {
    expect(JSON.parse(safeJsonForScript(42))).toBe(42)
    expect(JSON.parse(safeJsonForScript(true))).toBe(true)
  })
})

describe('safeJsonForScript — null e undefined', () => {
  test('7. null → "null" e undefined → "null"', () => {
    expect(safeJsonForScript(null)).toBe('null')
    expect(safeJsonForScript(undefined)).toBe('null')
  })
})
