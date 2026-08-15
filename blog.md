# DeepSeek Harness：一个"一切皆插件"的 AI Agent 运行时框架

> 从源码到运行，带你理解 DeepSeek 是如何把自己开源的

---

## 一、什么是 DeepSeek Harness？

想象一下，你正在搭积木。每一块积木都是一个独立的功能——模型对话、执行命令行、读写文件、启动子任务、管理会话历史……你需要的时候拿一块来用，不需要的时候扔掉它，完全不影响整体。

DeepSeek Harness（简称 `dsh`）就是这样一个积木框架。它是 DeepSeek AI 开源的 AI Agent 运行时框架，底层基于一个名为 [Cordis](https://github.com/cordiverse/cordis) 的插件化架构。它的核心理念非常简单：**一切皆插件**。

什么意思呢？就是框架里没有一个"不可替换的核心"。你想换掉模型提供方？写个插件。想加个新的工具？写个插件。想改 agent 的工作流程？写个插件。所有功能都以插件的形式存在，通过配置组合在一起，就像搭积木一样灵活。

这个项目用 TypeScript 写成，运行在 Node.js 上（需要 22.19+ 或 24+），用 pnpm 管理依赖（项目有 200+ 个包），用 Vitest 做测试。它是 DeepSeek 官方用来驱动自己产品（包括 web UI 和 CLI）的基础设施，现在也开放给了所有人。

### 它解决了什么问题？

在写这个项目之前，DeepSeek 团队发现他们面临一个常见但棘手的问题：**如何构建一个灵活、可扩展的 AI Agent 系统？**

- 如果模型提供方要换（从 DeepSeek 换成 Anthropic，或者换成百炼），要不要重写一大段代码？
- 如果工具集要扩展（加一个 web search、加一个 bash 执行），要不要改核心？
- 如果不同的人想用不同的工作模式（有的要 Web GUI，有的要命令行，有的要无服务器的一次性执行），要不要维护多套代码？

传统做法是把所有东西耦合在一起，改一处牵一发动全身。Harness 的做法是把一切都变成可插拔的插件，通过配置来组装，而不是通过改代码来改变行为。

---

## 二、核心概念：Cordis 插件框架

要理解 Harness，先要理解它底层的 Cordis 框架。用大白话说，Cordis 有五个核心想法：

### 1. 插件就是一个对象

插件可以是一个函数，也可以是一个类（继承自 `Service`）。它向框架贡献功能——注册服务、监听事件、注册工具、注入提示词片段。插件之间通过"上下文（Context）"通信，而不是直接 import 对方。

### 2. 上下文是一个服务仓库

你可以把 Context 理解为一个大的共享储物柜。每个服务都有自己的"标签"（比如 `ctx.llm`、`ctx.tools`、`ctx.sessions`）。插件A把服务放到储物柜里，插件B从储物柜里取出它，彼此不需要知道对方的存在。

### 3. 声明依赖

插件可以在配置里写明"我需要 `ctx.llm` 这个服务存在，才能启动"。框架会自动确保依赖的服务先就绪，你不需要手动控制加载顺序。

### 4. 类型化事件

插件之间通信靠事件。Cordis 定义了四种事件分发模式：

| 模式 | 说明 |
|------|------|
| `emit` | 广播通知，不等待结果 |
| `waterfall` | 中间件模式，每个监听器可以修改数据后传给下一个 |
| `parallel` | 所有监听器并行执行，等待全部完成 |
| `serial` | 监听器顺序执行，前一个的结果传给下一个 |

### 5. 注册是可逆的

插件注册的东西（工具、提示词、监听器）都是"副作用"。当插件被卸载时，这些副作用会被自动撤销。这意味着你可以热重载（HMR）——开发时改了代码，重新加载，旧的注册自动清理，新的注册生效。

---

## 三、Profile 和 Bundle：如何组装一个系统

理解了 Cordis，再来看 Harness 的两个重要概念：**Profile** 和 **Bundle**。

### Bundle（组合包）

Bundle 是一组插件及其配置的分发单元。你可以把它理解为一个"功能包"——比如"基础功能包"包含模型适配器、工具注册表、持久化、沙箱等；"Web UI 包"在基础包之上再加浏览器服务、API 网关、前端静态资源等。

每个 bundle 用 `cordis.patch.yml` 文件声明自己会往插件树里插入哪些行（entries）。

### Profile（配置档案）

Profile 是运行时的实际组装方案。它列出自己要用哪些 bundle，加上自己的 `cordis.patch.yml` 覆盖层，再加上用户自己的配置。项目自带两个 profile：

- **`web`**：启动一个 Web 服务器，提供浏览器 UI
- **`headless`**：无服务器的单次执行，适合脚本调用

组合顺序是：先按顺序加载所有 bundle，然后应用 profile 层的 patch，再应用 home 目录层的 patch，最后是命令行传入的 `--patch` 覆盖层。每一层都可以通过 `id` 覆盖或插入行。

你可以用 `dsh --profile web --dump-config` 查看当前机器实际启动的配置树——每一行都能被你自己的 patch 替换。

---

## 四、Agent 循环：一次对话是怎么发生的

这是 Harness 最核心的部分。让我用通俗的语言描述一下：

```
用户: "帮我写一个排序算法"
     ↓
┌─────────────────────────────────────────────────────┐
│  1. 驱动器领取输入，打开一个"轮次(turn)"              │
│  2. 组装提示词（系统提示词 + 工具 schema + 历史消息）  │
│  3. 发给模型 → 收到流式响应                           │
│  4. 模型说要调用工具 "read_file" → 执行工具            │
│  5. 把工具结果发回模型 → 模型继续处理                  │
│  6. 模型回复完成 → 关闭这个"步骤(step)"               │
│  7. 如果还有输入待处理，回到步骤 2                     │
│  8. 轮次结束                                         │
└─────────────────────────────────────────────────────┘
```

关键术语：
- **Step（步骤）**：一次模型请求 + 它触发的工具调用
- **Turn（轮次）**：零个或多个步骤。从领取用户输入开始，到模型不再需要工具、没有新输入为止结束
- **Round（轮）**：更外层的策略迭代，比如目标驱动的回合

所有这些交互都被记录到**会话日志（Session Log）**中。日志是仅追加的（append-only）——每条消息、每次工具调用、每个模型响应都以事件的形式写入。这不是为了好看，而是因为：

1. **持久化**：日志可以存到文件（JSONL 或 SQLite），下次恢复时从头重放就能重建状态
2. **可推导**：模型看到的对话历史不是单独存储的，而是从日志"派生"出来的
3. **一致性保证**：框架有一个不变量——"模型可见的，一定在日志中"

---

## 五、能力 Seams：可替换的积木块

Harness 最精巧的设计是 **Seam（接缝）** 概念。每个"能力域"都是一条 seam，包含三个角色：

| 角色 | 说明 | 例子 |
|------|------|------|
| **Service Definition** | 接口定义，声明"我能做什么" | `ctx.llm` 抽象 LLM 服务接口 |
| **Service Provider** | 具体实现 | DeepSeek 适配器、pi-ai 适配器 |
| **Consumer** | 使用者 | 面向模型的工具 |

为什么要这样设计？因为你可以**只换 Provider，不动其他代码**。

比如文件系统：
- `ctx.fs` 是接口
- `dsh-fs-local` 是本地实现
- `dsh-fs-sandbox` 是沙箱实现
- `dsh-tool-fs` 是模型可见的 read/write/edit 工具（Consumer）

如果你把 `fs-local` 换成 `fs-sandbox`，所有用到文件系统的工具（read_file、write_file、bash 执行的子进程、LSP 等）都会自动进入沙箱——无需改动一行工具代码。

这就是"一切皆插件"的真正威力：**换一个 Provider，整个产品行为随之改变**。

---

## 六、Web UI：你的对话界面

Harness 自带一个完整的 Web UI，基于 React + Vite 构建。它不是一个独立的 SPA 应用，而是 Harness 自身的一个 profile（`web` profile）。

### 架构分层

```
浏览器端（Client）                     主机端（Host）
┌──────────────────────┐             ┌──────────────────────┐
│ React UI 组件 (30+)   │◄──RPC────►│ HTTP 服务器            │
│ - 对话渲染           │  JSON-RPC  │ - API 网关            │
│ - 设置编辑器         │  SSE 事件  │ - 会话管理            │
│ - 工具调用展示       │            │ - 文件系统访问         │
│ - 插件配置           │            │ - 模型路由             │
└──────────────────────┘             └──────────────────────┘
```

- **浏览器端**：用模块系统动态加载 React 插件包（`ui-conversation`、`ui-tool`、`ui-settings` 等 30+ 个包）
- **主机端**：Node.js 进程，暴露 HTTP API（`/api/llm.providers`、`/api/settings`、`/api/sessions` 等）
- **通信**：HTTP POST + SSE 事件流（长连接推送实时更新）

### 启动方式

```bash
# 从源码运行
pnpm install
pnpm run build
pnpm dsh web

# 或从 npm 直接运行
npx @deepseek-ai/dsh web
```

默认地址是 `http://127.0.0.1:3080`。支持 `--port` 指定端口，`--trusted-host` 添加信任的 LAN 地址。

---

## 七、配置系统：settings.yaml 和 credentials

Harness 有两套配置：

### Settings（设置）

存在 `$DSH_HOME/settings.yaml`，是结构化的 YAML 文档。支持多个 namespace：

```yaml
llm-deepseek:
  apiKeyEnv: DEEPSEEK_API_KEY
  models:
    - id: deepseek-v4-flash
      name: DeepSeek-V4-Flash
      contextWindow: 1000000
llm-pi-ai:
  providers:
    openai:
      apiKeyEnv: OPENAI_API_KEY
      baseURL: https://api.openai.com/v1
    anthropic:
      apiKeyEnv: ANTHROPIC_API_KEY
      api: anthropic-messages
      baseURL: https://api.anthropic.com
ui-theme:
  preference: dark
permission:
  defaultPreset: workspace-write
```

Settings 支持热重载——改了文件不用重启服务。

### Credentials（凭据）

存在 `$DSH_HOME/.credentials.yaml`，存储 API 密钥等敏感信息：

```yaml
DEEPSEEK_API_KEY: sk-xxx
OPENAI_API_KEY: sk-xxx
```

密钥永不暴露在日志或 API 响应中。`credentials.describe` 只返回"是否已配置"和"来源"（env/file），不返回实际值。

---

## 八、工具系统：模型能做什么

模型通过工具与环境交互。Harness 的工具系统有以下几个特点：

### 1. 工具定义是完整的

每个工具包含：名称、描述、参数 schema（JSON Schema）、输出 schema、执行函数、超时设置、并发性标记、UI 呈现函数。模型看到的只有名称、描述和参数 schema——执行函数和输出 schema 不暴露给模型。

### 2. 工具执行有安全护栏

- **沙箱**：通过 `ctx.sandbox` 限制进程能访问的文件和系统资源
- **审批策略**：危险操作（写文件、执行命令）可以要求用户确认
- **超时**：每个工具可以设超时，超时后自动中止
- **并行安全**：标记为 `isConcurrencySafe` 的工具可以并行执行

### 3. 工具是作用域化的

工具可以通过 `agent.ctx` 注册到特定 agent 的作用域内。一个 agent 可以看到全部工具，另一个 agent 可能只能看到部分工具。这为多租户和权限控制提供了基础。

---

## 九、子 Agent：Agent 里面还有 Agent

Harness 支持子 agent 委托——主 agent 可以 spawn 一个新的 agent 去执行子任务，然后等待结果。这类似于人类的"派下属去办一件事"。

支持三种子 agent 后端：
- **Fork**：进程内 fork，共享状态，一次性的
- **Spawn**：进程内 spawn，隔离状态，可继续
- **ACP**：外部子 agent（通过 JSON-RPC stdio 通信）

子 agent 的汇报通过 `tool-subagent-report` 工具传回主 agent，主 agent 可以据此决定下一步。

---

## 十、为什么这个项目值得学习

### 1. 架构设计的教科书级别

从插件系统到事件驱动，从能力接缝到作用域注册，从事件溯源到会话投影——这个项目几乎涵盖了现代分布式系统的所有经典设计模式，而且都写得很干净。

### 2. TypeScript 类型系统的极致运用

项目大量使用了 TypeScript 的高级特性： branded types（品牌化类型）、merge-extensible unions（可合并扩展的联合类型）、conditional types（条件类型）、infer（推断）、mapped types（映射类型）。读懂这个项目的代码，你对 TypeScript 类型的理解会跃升一个档次。

### 3. 测试驱动的高质量

每个包都有对应的测试，覆盖率要求 100%。测试类型也很丰富：单元测试、快照测试、e2e 测试、web 性能测试、replay 测试。项目还维护了一套"契约测试"机制，确保 host 端和 client 端的接口不会漂移。

### 4. 工程纪律

- 每个包有独立的 README（中英双语）
- 架构决策记录在 `.agents/notes/` 下
- 变更通过 `cordis.patch.yml` 覆盖，不直接修改共享配置
- 代码规范严格（oxlint、knip、publint 等多层检查）

---

## 十一、上手指南

### 安装

```bash
git clone https://github.com/deepseek-ai/deepseek-harness.git
cd deepseek-harness
pnpm install
```

### 启动 Web UI

```bash
pnpm run build
pnpm dsh web
```

打开 http://127.0.0.1:3080，进入 Settings → Models，配置你的 API 密钥。

### 添加自定义 LLM 提供方

编辑 `~/.dsh/settings.yaml`：

```yaml
llm-pi-ai:
  providers:
    my-provider:
      apiKeyEnv: MY_API_KEY
      api: openai-completions    # 或 anthropic-messages
      baseURL: https://your-api.example.com/v1
      models:
        - id: my-model
          name: My Model
          contextWindow: 128000
          maxTokens: 8192
```

然后编辑 `~/.dsh/.credentials.yaml`：

```yaml
MY_API_KEY: your-actual-api-key-here
```

重启服务即可。

### 从源码运行单次任务

```bash
pnpm dsh --profile headless "帮我分析一下这个项目的架构"
```

---

## 十二、总结

DeepSeek Harness 不仅仅是一个工具，它是一个关于**如何构建灵活系统**的教学案例。它的核心思想可以概括为三句话：

1. **一切皆插件**：没有特权核心，所有功能都是可插拔的
2. **配置驱动行为**：改行为不用改代码，改配置就行
3. **日志即真相**：一切 observable 的东西都来自仅追加的日志，可重建、可重放、可调试

如果你正在构建 AI Agent 系统，或者对可扩展的软件架构感兴趣，这个项目非常值得深入研究。它的代码量不小（200+ 包），但每个包的职责都很清晰，配合详尽的中文文档，阅读体验很好。

最后，用项目的一句话来结尾：

> **"There is no privileged core to patch: you extend dsh by mounting a plugin beside the others."**

没有特权核心需要打补丁——你通过在旁边挂载插件来扩展 Harness。这就是"一切皆插件"的真谛。
