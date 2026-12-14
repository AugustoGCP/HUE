// Serializador JSON seguro para embutir dados do servidor dentro de blocos <script>.
// JSON.stringify nao escapa < > & U+2028 U+2029, permitindo que um dado com
// </script> encerre a tag e injete script (XSS). Este helper neutraliza esses
// caracteres convertendo-os em escapes \uXXXX, mantendo o JSON valido
// (JSON.parse reproduz o valor original).
function safeJsonForScript(value) {
  const json = JSON.stringify(value)
  if (json === undefined) return 'null'
  const BS  = String.fromCharCode(92)       // caractere barra invertida
  const esc = cp => BS + 'u' + cp           // ex.: esc('003c') -> < (texto)
  return json
    .split('<').join(esc('003c'))
    .split('>').join(esc('003e'))
    .split('&').join(esc('0026'))
    .split(String.fromCharCode(0x2028)).join(esc('2028'))
    .split(String.fromCharCode(0x2029)).join(esc('2029'))
}

module.exports = { safeJsonForScript }
