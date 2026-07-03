# Bridge Protocol

## HTTP

`GET /health`

```json
{
  "ok": true,
  "data": {
    "identity": "easyeda-bridge",
    "port": 49620,
    "extensionConnected": true
  }
}
```

`POST /execute`

```json
{
  "code": "return Object.keys(eda);",
  "timeoutMs": 30000
}
```

Success:

```json
{
  "ok": true,
  "data": ["sys_Dialog", "pcb_Document"]
}
```

## WebSocket

The EDA extension connects to the same host and port and sends:

```json
{
  "type": "hello",
  "role": "extension",
  "identity": "easyeda-bridge"
}
```

The bridge sends execution requests:

```json
{
  "type": "execute",
  "id": "uuid",
  "code": "return await eda.sch_Drc.check(true, false, true);"
}
```

The extension replies:

```json
{
  "type": "execute_result",
  "id": "uuid",
  "ok": true,
  "result": []
}
```
