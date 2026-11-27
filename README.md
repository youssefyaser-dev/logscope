# LogScope

A log explorer that runs in the browser with no server. Paste or load log lines, search them with a small query language, and see where the noise is.

![Search](docs/screenshots/search.png)

## What it reads
- JSON lines (`ts`, `level`, `msg` and any other keys)
- logfmt (`time=... level=warn msg="slow" took_ms=420`)
- nginx combined access logs (level comes from the status: 5xx error, 4xx warn)
- anything else, as plain text with the level guessed from the words in it

Times are normalised to UTC milliseconds, including nginx dates with an offset.

## Query language
| Query | Meaning |
| --- | --- |
| `timeout` | line contains the word |
| `"payment gateway"` | exact phrase |
| `status:503` | field contains value |
| `status:>=500` | numeric comparison (`>`, `>=`, `<`, `<=`) |
| `status:502,503` | either value |
| `path:/api*` | wildcard |
| `level:>=warn` | level range |
| `-path:/static*` | leading `-` negates a term |

Terms are combined with AND. Clicking a level or a field value in the sidebar adds it to the query, clicking a histogram bar narrows to that time slice.

## Code
- `src/parse.js` line parsers
- `src/query.js` tokenizer and compiler, with errors for bad input
- `src/stats.js` histogram buckets and facet counts
- `src/sample.js` a fixed set of sample traffic with an incident in the middle

```js
import { parseLog } from './src/parse.js';
import { search } from './src/query.js';
search(parseLog(text), 'level:>=warn -path:/static*');
```

## Run
```
npm test
npm start   # http://localhost:8791
```
