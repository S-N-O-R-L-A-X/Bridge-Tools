# Bridge-Tools MCP server

把本 repo 的桥牌计算能力（四明手分析 DDS 引擎）暴露给任何支持 MCP 的"大模型客户端"。
模型无需自带桥牌知识 —— 回答关于某副牌"怎么打能拿几墩"时，通过工具拿到**确定性、可复现**的结果，而不是编造。

协议与模型无关：Claude Desktop / Cursor / VSCode / JetBrains / 各家 SDK 均可连接。

## 提供什么

| 工具 | 作用 |
| --- | --- |
| `analyze_double_dummy(pbn)` | 给定完整 52 张牌局（PBN），计算每一花色定约下每一家（N/S/E/W）全部明手的最佳可得墩数 —— 双明手最优解，精确而非估计。 |
| `next_plays(pbn, trump, plays)` | 首墩/某一墩的引牌分析：给定牌局+将牌+引牌方已出的牌（可空），返回该引牌方每张可能出牌的双明手得分。 |
| `deal_hands(boardSize, filters)` | 按每家特征（HCP 区间 / 固定牌型 / 模糊牌型区间 / 最长最短门 / 特定花色长度 / 尖张数 / 已知亮牌）随机发牌，返回 PBN + 各家点力与牌型。与网页端 Deal 页面同一套算法。 |
| `suggest_call(hand, auction, dealer, vul, seat)` | 基于精简 SAYC 规则给出下一声叫牌建议。校验整段叫牌是否合法、推算轮次，返回一个合法叫品、规则编号、中文解释和备选（最多 3 个）。 |

引擎复用 web 版同一套 DDS 编译产物：`../public/out.js`（内联 wasm）+ `../public/dds.js`，在 Node 里用 `vm` 加载，不重复构建。`deal_hands` 则复用 `src/workers/deal.worker.ts` 的发牌逻辑（`mcp/dealCore.js` 内的纯 JS 移植）。

## 运行

```bash
# 依赖只需装一次
cd mcp
npm install

# 手动启动（stdio 模式）
node server.mjs
```

独立于 web 应用的 `npm run dev`，mcp 目录自带 `package.json`，但它依赖 `../public/out.js` 与 `../public/dds.js` 存在。

## 接入客户端

MCP 用 stdio 传输。以 Claude Desktop 为例，在客户端配置的 `mcpServers` 中加：

```json
{
  "mcpServers": {
    "bridge-tools": {
      "command": "node",
      "args": ["E:/Github/Bridge-Tools/mcp/server.mjs"]
    }
  }
}
```

其他客户端（Cursor / VSCode Copilot / JetBrains 等）的 MCP 配置写法类似，都是指向这条启动命令。重启客户端后，模型即可在对话中自动调用本工具。

## PBN 输入格式

`analyze_double_dummy` 接受标准 PBN 单副牌："座次:四家手牌"，形如

```
N:AKQJT98.AKQJ.32. 54.32.54.KQJT9 6.KQJT98.AKQJ. AKQ
```

- 首位字符（N/E/S/W）为引牌方
- 四家手牌以空格分隔，顺序 N、E、S、W
- 每手按 S.H.D.C 四门用 `.` 分隔，10 写作 `T`
- 每家必须恰好 13 张、52 张不重复，否则引擎返回 `-14` 等错误码（会被翻译成可读报错）

## 叫牌建议 `suggest_call`

确定性的 SAYC-lite 规则引擎，**不调用大模型**：合法性由代码强制，规则命中后可解释。

### 输入

```json
{
  "hand": "AKQ32.K4.QJ5.982",
  "dealer": "N",
  "vul": "None",
  "seat": "N",
  "auction": ["1S", "Pass", "2NT", "Pass"],
  "system": "sayc-lite"
}
```

- `hand`（必填）：13 张手牌，按 **S.H.D.C** 顺序，10 写作 `T`，如 `"AKQ32.K4.QJ5.982"`。
- `auction`：轮到你之前的所有叫品，如 `["1S","Pass","2NT","Pass"]`；可用卡牌写法 `1C`…`7NT`、`Pass`、`X`、`XX`（大小写不敏感）。末尾的 `"?"` 会被忽略，不要包含你正要叫的那一声。
- `dealer`：`N` / `E` / `S` / `W`，默认 `N`。
- `vul`：`None` / `NS` / `EW` / `Both`，默认 `None`。
- `seat`（可选）：若填写，必须与 `dealer + auction` 推算出的轮次一致，用于发现叫牌顺序错误。
- `system`：目前只支持 `sayc-lite`。

### 输出

返回一段可读文本 + 结构化 JSON：

```json
{
  "seat": "N",
  "call": "4S",
  "rule": "rebid-major-jacoby",
  "explanation": "同伴 Jacoby 2NT，封局 4M",
  "alternatives": [
    { "call": "3S", "rule": "rebid-major-2over1-support-min", "explanation": "..." }
  ],
  "hand": { "hcp": 15, "shape": [5, 2, 3, 3], "balanced": true }
}
```

`call` 一定会通过 `legalCalls` 校验；整段 `auction` 若含非法叫品、已结束或轮次不符，会直接抛错而不是给建议。

### 覆盖范围

- 开叫：1NT / 2NT / 2♣ 强开叫、1♠/1♥/1♦/1♣、弱二、三阶阻击、无牌力时 Pass。
- 应叫：1NT 的 Stayman / Jacoby 转移、高花与低花加叫、二盖一、2♣ 应叫、弱二应叫。
- 后续：Stayman 答叫、转移接受、开叫人再叫（含 1NT 后邀请/封局、Jacoby、2/1、反式低花）。
- 竞争：一阶争叫、1NT 争叫、技术性加倍、否定性加倍、争叫后的加叫/扣叫、同伴加倍后的应叫、争叫方再叫。
- 未覆盖：满贯约定（Blackwood/RKC/控制扣叫）、复杂邀叫体系、部分竞叫（如支持性加倍、Michael's）等。

### 测试

```bash
node --test mcp/bidding.test.mjs
```

## 验证

服务器自检可用 MCP 协议标准握手：`initialize` → `tools/list` → `tools/call`。例如：

```json
{"name":"analyze_double_dummy","arguments":{"pbn":"N:KS..A..."}}
{"name":"deal_hands","arguments":{"boardSize":2,"filters":{"N":{"points":[15,17],"ambiguousShape":[[5,5],[3,4],[2,4],[2,3]]},"S":{"points":[0,10],"cards":["AS","KD"]}}}}
```

`filters` 内的每家门口字段（均可省略）：

| 字段 | 含义 |
| --- | --- |
| `points` | HCP 区间 `[min, max]` |
| `shapes` | 固定牌型 `[S,H,D,C]`，四门和须为 13 |
| `ambiguousShape` | 每门张数范围 `[[minS,maxS],[minH,maxH],[minD,maxD],[minC,maxC]]` |
| `maxsuit` / `minsuit` | 最长 / 最短门张数的上下限 |
| `havesuit` | 必须有某一门长度落在给定集合，如 `[4,5]` |
| `solid` | 最长门至少含 A/K/Q/J 中的 3 张 |
| `maxace` / `minace` | A 数量上限 / 下限 |
| `cards` | 已知亮出的牌，如 `["AS","KD","TS"]`（T=10） |

DDS 忙时单次求解在毫秒/十毫秒级；结果缓存由 `dds.js` 内部 cache 自动完成（同 PBN 只算一次）。发牌服从约束时可能重试多次，单副在 <100ms 量级（求解慢时以毫秒/十毫秒计）。

## TODO / 扩展思路

- [x] `deal_hands`（按约束随机发牌，复用 `src/workers/deal.worker.ts` 逻辑）
- [x] `suggest_call`（SAYC-lite 规则叫牌建议，含合法性与中文解释）
- [ ] 满贯约定（Blackwood / RKC / 控制扣叫）与更多竞叫约定
- [ ] `suit_probability`（某分布/关键张位置的概率，复用 `src/Components/Probability/*` 的算法）
- [ ] `render_pbn`（把 PBN 渲染成 ASCII 桥牌竖排，供模型直观展示给用户）
- [ ] SSE / streamable HTTP 传输（供远程部署）