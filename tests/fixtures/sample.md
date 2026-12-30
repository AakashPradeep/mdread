# Sample document

A generic document for exercising the offline reader. Unicode: café 日本語.

## Table

| Feature | Status |
|---|---|
| Markdown | Supported |
| Mermaid | Supported |

## Flowchart

```mermaid
flowchart LR
    A[Open document] --> B[Read locally]
    B --> C[Export HTML]
```

## Sequence

```mermaid
sequenceDiagram
    participant User
    participant Reader
    User->>Reader: Open document
    Reader-->>User: Render Markdown
```

## Pie

```mermaid
pie title Example tasks
    "Reading" : 60
    "Writing" : 40
```

## Notes

- **Bold** and *italic* text.
- A [section link](#table).

```python
print("Hello, document")
```
