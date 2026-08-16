# DeepSeek Harness 项目结构

**项目名称**: DeepSeek Harness (`dsh`)
**技术栈**: TypeScript (ESM), Node.js ^22.19 || >=24, pnpm 11, Vitest, React
**包管理器**: pnpm workspaces (50+ 子包)
**底层框架**: [Cordis](docs/cordis-primer.md) — 插件化 agent 运行时，一切皆插件

## 核心架构

DeepSeek Harness 是一个**基于 Cordis 插件框架的 agent 运行时系统**。每个功能都是可插拔的插件，通过 `ctx.effect()` / `ctx.on()` / `ctx.waterfall()` 注册到共享上下文中。

关键概念：
- **Capability Seam (能力接缝)**: 每个能力域 = Service Definition (抽象接口) + Service Provider (具体实现) + Consumer (使用方)
- **Session Event**: 事件驱动持久化日志，model-visible 的任何内容都必须可重建于 session log
- **Bundle / Profile**: 安装层是 bundle (cordis.yml 配置+代码)，Profile 是 bundle 的有序组合
- **Agent Turn**: step = 一次模型请求+其工具调用；turn = 0 或多 step

## 目录结构概览

```
deepseek-harness/
├── apps/           # 应用入口 (CLI + Web)
├── packages/       # 所有功能模块 (50+ group, ~200 packages)
├── vendor/         # Vendored Cordis 源码 (pinned)
├── native/         # 原生组件 (Landlock sandbox)
├── python/         # Python SDK + 运行时
├── examples/       # 可运行的示例 (cordis.yml)
├── docs/           # 文档 (中英双语)
├── website/        # VitePress 文档站点
├── scripts/        # CI gates + 代码生成器
├── assets/         # 静态资源
├── patches/        # npm patches (node-pty 等)
└── .agents/        # Agent workflows & notes
```

## packages/ 分组详解

### core/ — 产品 API 脊柱
核心运行时骨架，所有上层构建于此。

| 包 | 作用 |
|---|---|
| `session/` | 事件溯源的 session 日志和内存存储 (`ctx.sessions`) |
| `system-prompt/` | Prompt 段和 tool schema 组装 (`ctx.systemPrompt`) |
| `tools/` | 有作用域的 tool 注册表和受保护执行管线 (`ctx.tools`) |
| `agent/` | Agent 接口、注册表、事件词汇 (`ctx.agents`) |
| `agent-loop/` | 默认 agent 驱动循环 (`ctx.agentLoop`) |
| `agent-default-model/` | 部署默认模型选择 (`ctx.agentDefaultModel`) |
| `scope/` | 带作用域的注册原语 (库级，无 ctx key) |

### llm/ — LLM 能力域
| 包 | 作用 |
|---|---|
| `llm/` | 抽象 LLM 服务接口 (`ctx.llm`) |
| `llm-deepseek/` | DeepSeek chat-completions 适配器 |
| `llm-pi-ai/` | pi-ai 后端适配器 (design-verification twin) |
| `llm-retry/` | 按提供商路由的重试策略 |
| `token-meter/` | 可重放的 token 计量服务 |

### shell/ — Shell 能力域
| 包 | 作用 |
|---|---|
| `shell/` | 抽象 bash 执行器接缝 (`ctx.shell`) |
| `bash-local/` | 本地子进程实现 |
| `bash-sandbox/` | 沙箱约束的 bash 执行 |
| `pwsh-local/` | 本地 PowerShell 实现 |
| `pwsh-sandbox/` | 沙箱约束的 PowerShell 执行 |
| `tool-bash/` | 模型可见的 bash tool |
| `tool-bash-persistent/` | 持久化 PTY bash tool |
| `tool-pwsh/` | 模型可见的 pwsh tool |
| `shell-env/` | 管理的 DSH_* 环境变量注册表 |

### fs/ — 文件系统能力域
| 包 | 作用 |
|---|---|
| `fs/` | 抽象文件系统接缝 (`ctx.fs`) |
| `fs-local/` | 本地文件系统实现 |
| `fs-sandbox/` | 沙箱约束的文件系统实现 |
| `fs-observation-policy/` | 文件写入前观察策略 |
| `tool-fs/` | 模型可见的 read/write/edit tools |
| `tool-fs-search/` | glob/grep 发现工具 (ripgrep) |
| `tool-str-replace-editor/` | 结构化字符串编辑 tool |

### subprocess/ — 子进程能力域
| 包 | 作用 |
|---|---|
| `subprocess/` | 抽象子进程接缝 |
| `subprocess-local/` | 本地进程树提供者 |

### terminal/ — 持久终端能力域
| 包 | 作用 |
|---|---|
| `terminal/` | 持久 PTY 会话接缝 (`ctx.terminal`) |
| `terminal-bash/` | bash PTY 后端 |
| `tool-terminal/` | 模型可见的 6 个 PTY tools |

### subagent/ — 子 agent 能力域
| 包 | 作用 |
|---|---|
| `subagent/` | 抽象子 agent 注册表 (`ctx.subagents`) |
| `subagent-fork-in-process/` | 进程内 fork 后端 |
| `subagent-spawn-in-process/` | 进程内 spawn 后端 |
| `subagent-acp/` | 外部 ACP 子 agent (spawn subprocess) |
| `subagent-claude-code/` | Claude Code 子 agent |
| `subagent-codex/` | Codex 子 agent |
| `subagent-dsh-sdk/` | dsh SDK JSON-RPC 子 agent |
| `tool-subagent/` | 模型可见的子 agent 委托 tool |
| `tool-subagent-control/` | send_message/interrupt/list tools |
| `tool-subagent-report/` | 子 agent report tool |

### web/ — Web 访问能力域
| 包 | 作用 |
|---|---|
| `web/` | 抽象 Web 能力接缝 (`ctx.web`) |
| `web-fetch-http/` | HTTP(S) fetch 提供者 |
| `web-search-deepseek/` | DeepSeek 搜索适配器 |
| `web-search-exa/` | Exa 搜索适配器 |
| `web-search-perplexity/` | Perplexity 搜索适配器 |
| `tool-web/` | 模型可见的 web_search/web_fetch tools |

### session/ — Session 持久化域
| 包 | 作用 |
|---|---|
| `session-persistence/` | 抽象持久化接缝 |
| `session-persistence-jsonl/` | JSONL 持久化后端 |
| `session-persistence-sqlite/` | SQLite 持久化后端 |
| `session-projection/` | Session 投影注册表 |
| `session-projection-cache/` | 持久化投影缓存 |
| `session-title/` | Session 标题服务 |
| `session-telemetry/` | Session 遥测采集 |
| `session-telemetry-otel/` | OpenTelemetry 后端 |
| `session-checkpoint-policy/` | 检查点策略 (模型请求前/工具副作用前) |
| `session-stats/` | 会话统计投影 |

### sandbox/ — 进程沙箱域
| 包 | 作用 |
|---|---|
| `sandbox/` | 抽象进程沙箱接缝 (`ctx.sandbox`) |
| `sandbox-local/` | 本地沙箱后端 (bwrap/Landlock/Seatbelt/Windows ACL) |
| `sandbox-windows-acl/` | Windows ACL 受限令牌实现 |
| `sandbox-policy/` | 每次调用的沙箱策略解析 |

### storage/ — 通用存储域
| 包 | 作用 |
|---|---|
| `storage/` | 存储 hub (`ctx.storage`) |
| `storage-domain/` | 域数据 form (KV domains) |
| `storage-json/` | JSON 文件 KV 后端 |
| `storage-sqlite/` | SQLite KV 后端 |

### settings/ — 用户设置域
| 包 | 作用 |
|---|---|
| `settings/` | 抽象设置接缝 (`ctx.settings`) |
| `settings-file/` | settings.yaml 文件提供者 |

### credentials/ — 凭据域
| 包 | 作用 |
|---|---|
| `credentials/` | 抽象凭据接缝 (`ctx.credentials`) |
| `credentials-local/` | .env 文件提供者 |

### attachment/ — 附件域
| 包 | 作用 |
|---|---|
| `attachment/` | 抽象附件存储接缝 |
| `attachment-local/` | 内容寻址的本地存储 |

### compaction/ — 上下文压缩域
| 包 | 作用 |
|---|---|
| `compaction/` | 抽象压缩服务接缝 (`ctx.compaction`) |
| `compaction-basic/` | token-meter 驱动的压缩策略+LLM 摘要 |
| `compaction-tool-result-pruner/` | 免 LLM 的工具结果裁剪 |
| `command-compact/` | 手动压缩斜杠命令 |

### goal/ — 目标管理域
| 包 | 作用 |
|---|---|
| `goal/` | 事件溯源的同 session 目标状态 (`ctx.goal`) |
| `goal-round-driver/` | 竞争防护的目标轮次驱动 |
| `tool-goal/` | 模型可见的目标 tools |
| `command-goal/` | 持久化目标的斜杠命令 |

### workflow/ — 工作流能力域
| 包 | 作用 |
|---|---|
| `workflow/` | 抽象工作流接缝 (`ctx.workflowEngine`) |
| `workflow-worker-thread/` | worker-thread 引擎实现 |
| `tool-workflow/` | 执行 JS 编排脚本的 tool |
| `tool-ralph/` | Fresh-agent Ralph 循环 tool |

### schedule/ — 计划调度域
| 包 | 作用 |
|---|---|
| `schedule/` | Agent 作用域的 after/at/fixed-rate 提醒 |

### guard/ — 循环卫生域
| 包 | 作用 |
|---|---|
| `repeat-tool-reminder/` | 重复工具调用提醒 |
| `timeout-policy/` | 工具执行超时策略 |

### context/ — 请求上下文域
| 包 | 作用 |
|---|---|
| `agent-instructions/` | AGENTS.md/CLAUDE.md 工作区指令加载 |
| `session-reference/` | 跨 session 快照引用 |
| `time-context/` | 当前时间和已用时间上下文 |
| `tmux-context/` | tmux pane/window 位置上下文 |

### skill/ — 技能域
| 包 | 作用 |
|---|---|
| `skill/` | 技能提供者注册表 (`ctx.skills`) |
| `skill-filesystem/` | 本地文件系统技能提供者 |
| `skill-badge/` | dsh badge 技能提供者 |
| `tool-skill/` | 模型可见的技能加载 tool |

### lsp/ — 语言服务器域
| 包 | 作用 |
|---|---|
| `lsp/` | 抽象 LSP 能力接缝 (`ctx.lsp`) |
| `lsp-stdio/` | 通用 stdio LSP 提供者 |
| `tool-lsp/` | 模型可见的 lsp tool (goToDefinition 等) |

### todo/ — TODO 工具域
| 包 | 作用 |
|---|---|
| `tool-todo/` | 模型可见的 todo_write tool |

### plan/ — 规划模式域
| 包 | 作用 |
|---|---|
| `plan-mode/` | 已记录的 per-agent 规划模式 + 斜杠命令 |

### preset/ — 预设配置域
| 包 | 作用 |
|---|---|
| `agent-presets/` | 从 preset cordis.yml 构建 per-session agent |
| `persona/` | 部署 persona 章节 |

### extensions/ — 自修改扩展域
| 包 | 作用 |
|---|---|
| `cordis-client-runner/` | Cordis 客户端运行器 |
| `cordis-host-runner/` | Cordis 主机运行器 |
| `tool-cordis/` | 模型可见的 cordis tool (运行时自修改) |
| `ui-cordis/` | Cordis 设置 UI |

### hooks/ — 钩子桥接域
| 包 | 作用 |
|---|---|
| `hook-protocol/` | Claude Code/Codex hook 协议共享库 |
| `hooks-claude-code/` | Claude Code hooks.json 桥接 |
| `hooks-codex/` | Codex hooks.json 桥接 |

### interaction/ — 人机交互域
| 包 | 作用 |
|---|---|
| `commands/` | UI 斜杠命令注册表 |
| `permission-presets/` | 权限预设选择 |
| `user-approval/` | 用户审批接缝 (`ctx.approval`) |
| `user-questions/` | Agent 运行中提问人类接缝 (`ctx.userQuestions`) |
| `tool-ask-user/` | 模型可见的 ask_user_question tool |

### jobs/ — 后台任务域
| 包 | 作用 |
|---|---|
| `jobs/` | 后台任务注册表 (`ctx.jobs`) |
| `jobs-local/` | 进程本地实现 |
| `tool-jobs/` | job_output/job_list/job_kill tools |

### spill/ — 溢出存储域
| 包 | 作用 |
|---|---|
| `spill/` | 抽象溢出存储接缝 (`ctx.spillStore`) |
| `spill-local/` | 本地文件实现 |
| `spill-policy/` | 工具结果溢出策略 |

### code-runtime/ — 代码执行域
| 包 | 作用 |
|---|---|
| `code-runtime/` | 抽象代码执行接缝 (`ctx.codeRuntime`) |
| `code-runtime-worker-thread/` | Worker-thread 实现 |

### e2b/ — E2B 沙箱 (POC)
| 包 | 作用 |
|---|---|
| `e2b/` | E2B 适配器 |
| `fs-e2b/` | E2B 文件系统 |
| `subprocess-e2b/` | E2B 子进程 |

### acp/ — Agent Client Protocol
| 包 | 作用 |
|---|---|
| `acp/` | 自动化专用 ACP server (JSON-RPC stdio) |

### mcp/ — MCP 桥接
| 包 | 作用 |
|---|---|
| `mcp-client/` | MCP 客户端桥接 (注册 MCP server tools 到 ctx.tools) |

### typert/ — 类型图生成器
| 包 | 作用 |
|---|---|
| `generator/` | TypeScript 项目分析和模型驱动的类型图生成 |
| `loader/` | Loader 集成，加载生成的 Typert 贡献 |
| `protocol/` | 编译器无关的 Remote metadata 和协议 |
| `registry/` | 运行时注册表，反射 + Zod schemas |

### api/ — 远程 API 网关
| 包 | 作用 |
|---|---|
| `gateway/` | Typert Remote Host dispatcher + Client API endpoint |
| `remotes/` | Remote BFF 组装 + Host Agent/Session 查找策略 |

### sdk/ — 运行时 SDK
| 包 | 作用 |
|---|---|
| `protocol/` | 共享 wire protocol (newline-delimited JSON-RPC stdio) |
| `server/` | 进程外 SDK 客户端的 JSON-RPC server |
| `client/` | TypeScript 客户端 SDK (`DeepSeekHarness` 类) |

### host/ — Web GUI 主机端
| 包 | 作用 |
|---|---|
| `webserver/` | HTTP 路由注册 (无 harness 概念) |
| `frontend-static/` | SPA dist 服务 |
| `apiproxy/` | API 网关插件 (`ctx.apiProxy`) |
| `plugin-inventory/` | 只读 Remote 插件状态投影 |
| `directory-picker*/` | 目录选择接缝 (abstract + native + browse) |

### client/ — Web GUI 浏览器端
| 包 | 作用 |
|---|---|
| `web/` | 浏览器 shell 启动入口 (`bootWebShell`) |
| `modules/` | 浏览器端模块加载系统 |
| `web-react/` | React 胶水层 (SlotRenderer, SessionProvider) |
| `connection/` | HTTP/WebSocket 双流通信 + 重连 |
| `hmr/` | 开发热重载 (SSE rebuilt frames → fiber swap) |
| `locale/` | zh/en 本地化 |
| `runtime/` | 核心服务: SlotRegistry, SessionRuntime |
| `schema-form/` | Settings 编辑器 schema/draft 层 |
| `ui-*` (30+ packages) | 纯 React UI 组件插件 |

### bundle/ — 安装层 bundle
| 包 | 作用 |
|---|---|
| `base/` | 所有 profile 的第一层: model adapters, tools, persistence, sandbox |
| `headless/` | 无服务器的单次 runner bundle |
| `web-app/` | 浏览器应用 bundle (web 层 + frontend dist 服务) |

### feedback/ — 反馈域
| 包 | 作用 |
|---|---|
| `command-feedback/` | 日志型 session 反馈 + 斜杠命令 |
| `message-feedback/` | 逐消息评分和备注 |

### identity/ — 身份域
| 包 | 作用 |
|---|---|
| `anonymous-user-id/` | 匿名身份 (遥测和反馈关联) |

### workspace/ — 工作区域
| 包 | 作用 |
|---|---|
| `workspace/` | Workspace 实体定义 |

### util/ — 工具库
| 包 | 作用 |
|---|---|
| `brand/` | 类型品牌化 (`Branded<B>`) |
| `atomic-write/` | 原子文件写入 |
| `home-paths/` | Harness home/path 辅助 |
| `launch-environment/` | 启动环境设置 |
| `native-command/` | 原生命令执行 |
| `output-retention/` | 输出保留 |
| `timeout/` | 超时控制 |

### runtime-diagnostics/ — 运行时诊断
| 包 | 作用 |
|---|---|
| `invariants/` | Package 自有运行时不变量注册服务 |

### test-support/ — 测试支持
| 包 | 作用 |
|---|---|
| `agent-loop-testkit/` | Agent loop 测试工具 |
| `llm-mock-server/` | LLM mock 服务器 |
| `llm-replay/` | LLM replay 支持 |
| `acp-snapshot/` | ACP 快照测试 |
| `client-runtime/` | Client 功能包测试支持 |
| `loader-smoke/` | Loader smoke 测试 |

## apps/ 应用入口

| 路径 | 包名 | 作用 |
|---|---|---|
| `apps/cli/` | `@deepseek-ai/dsh` | 主 CLI: profile 启动、插件管理、`dsh web` 子命令 |
| `apps/web/` | `@deepseek-ai/dsh-web-frontend` | Web 前端: Vite build over dsh-client-web shell |

## native/ — 原生组件

| 路径 | 作用 |
|---|---|
| `native/landlock-run/` | Landlock sandbox launcher (Rust 源码)，用于 Linux Landlock 沙箱 |

## python/ — Python SDK

| 路径 | 作用 |
|---|---|
| `python/sdk-runtime/` | Python SDK 运行时部署根 (依赖清单) |

## examples/ — 示例

| 路径 | 作用 |
|---|---|
| `examples/acp-agent/` | ACP 自动化 agent 示例 |
| `examples/headless-agent/` | 无头 agent 示例 |
| `examples/jsonrpc-agent/` | JSON-RPC agent 示例 |
| `examples/mcp-memory/` | MCP 内存示例 |
| `examples/web-cordis/` | Web + Cordis 示例 |
| `examples/web-schedule/` | Web + 调度示例 |

## 关键开发命令

```sh
pnpm install              # 安装依赖
pnpm run build            # tsc + tsdown 构建 lib/types 和 runtime bundle
pnpm run test             # vitest 单元测试
pnpm run test:snapshot    # 无 API key 的 replay 快照测试
pnpm run typecheck        # 类型检查
pnpm run lint             # oxlint 代码检查
pnpm run hygiene          # knip + publint + constraints + license 验证
pnpm dsh --profile headless "task"  # 从源码运行单次任务
```

## 插件贡献模式

```typescript
// Service 插件 (default export)
export class MyService extends Service { ... }

// Function 插件 (named exports)
export const name = 'my-plugin'
export const inject = { ctxKey: 'ctx.foo' }
export const Config = z.object({...})
export function apply(ctx) { ctx.effect(() => dispose) }

// 注册效果 — 所有贡献走 ctx.effect() / ctx.on() / ctx.waterfall()
```

## 事件类型

- **Session 事件** (`session/*`): 持久化日志，重启后可重建
- **Agent 事件** (`agent/*`): 携带 live Agent，用于观察/拦截在途工作
- **Capability 事件** (`fs/*`, `tools/*` 等): 将策略和适配器挂接到能力接缝

## 重要文档

- `docs/architecture.md` — 架构总览 (修改 packages/ 前必读)
- `docs/cordis-primer.md` — Cordis 插件框架入门
- `docs/subsystems/core.md` — Agent loop 详细映射
- `docs/subsystems/client-modules.md` — Client UI 架构
- `docs/glossary.md` — 术语表
- `packages/AGENTS.md` — 包级别编码规范
- `.agents/notes/` — 架构决策记录 (Agent Notes)
