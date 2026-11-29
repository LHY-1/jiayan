# 餐饮下单应用 - 飞书消息通知后端集成需求拆解文档

## 产品概述

- **产品类型**: 餐饮点单系统（下单 + 制作流程 + 飞书消息通知）
- **场景类型**: <scene_type>prototype-app</scene_type>
- **目标用户**: 消费者（下单）、厨师（接单制作）、运营人员
- **核心价值**: 通过飞书消息实现订单全链路实时通知，提升下单-制作-交付的协同效率
- **界面语言**: 中文
- **主题偏好**: 浅色
- **导航模式**: 路径导航
- **导航布局**: Topbar（消费者端，简洁点单）+ 厨师端独立区域

---

## 需求澄清

- **用户原话核心**: 给已有应用加后端能力，下单时飞书通知厨师和用户；厨师开始制作、完成制作时飞书通知用户
- **使用场景**: 餐饮门店/线上点餐场景，用户下单后厨师收到通知开始制作，制作节点同步通知用户
- **交付物形态**: 可交互的点餐应用，含前端页面 + 后端订单状态流转 + 飞书消息推送
- **关键动作识别**:
  - **下单**（创建订单）→ 触发飞书消息（厨师 + 用户）
  - **开始制作**（状态变更）→ 触发飞书消息（用户）
  - **完成制作**（状态变更）→ 触发飞书消息（用户）

---

## 页面结构总览

| 页面名称 | 文件名 | 路由 | 页面类型 | 入口来源 |
|---------|-------|------|---------|---------|
| 菜单/下单页 | `MenuOrderPage.tsx` | `/` | 一级 | 导航 |
| 厨师工作台 | `KitchenPage.tsx` | `/kitchen` | 一级 | 导航 |
| 订单详情页 | `OrderDetailPage.tsx` | `/order/:id` | 二级 | 下单页→提交成功 / 厨师工作台→订单卡片点击 |

> **页面类型说明**：
> - **一级页面**：菜单下单页（用户视角）、厨师工作台（厨师视角）
> - **二级页面**：订单详情页，两端共用，展示订单状态与通知记录

---

## 页面布局建议

### 菜单/下单页 (`/`)
- **布局模式**: 左右分栏（桌面端），上下堆叠（移动端）
- **视觉重心**: 菜单商品列表 + 右侧购物车
- **结果承载区**: 右侧购物车面板（实时汇总）+ 提交订单后弹出成功提示（含订单号 + 飞书通知已发送提示）
- **初始态**: 菜单列表展示，购物车为空状态

### 厨师工作台 (`/kitchen`)
- **布局模式**: 三列卡片流（待制作 / 制作中 / 已完成）
- **视觉重心**: 待制作订单卡片队列
- **结果承载区**: 订单状态变更后卡片移动到对应列 + toast 反馈"已通知用户"
- **初始态**: 各列展示对应状态订单，无订单时显示空状态

---

## 插件规划

| 插件实例名称 | 基于官方插件 | 业务用途 | 输出模式 | 所属页面 |
|------------|-----------|---------|---------|---------|
| feishu-order-notify | `send-feishu-message` | 订单状态变更时发送飞书消息通知（下单通知厨师/用户、开始制作通知用户、完成通知用户） | unary | 菜单下单页、厨师工作台 |

---

## 导航配置

- **导航布局**: Topbar
- **导航项**（仅一级页面）:
  | 导航文字 | 路由 | 图标(可选) |
  |---------|------|-----------|
  | 点单 | `/` | Utensils |
  | 厨师工作台 | `/kitchen` | ChefHat |

---

## 数据来源声明

| 数据/操作 | 来源类型 | 实现要求 | mock 兜底 |
|---|---|---|---|
| 菜单商品数据 | demo-mock | `src/data/menu.ts` 中定义菜品列表（id/名称/价格/分类/图片），含 `source: 'mock'` 字段 | ✅ 本身就是 mock，作为初始示例数据 |
| 订单数据 | local-persist | `localStorage` key=`__app_food_orders`，存储订单列表（含状态流转记录） | 初始 2-3 条 `source: 'mock'` 历史订单示例 |
| 当前购物车 | local-persist | `localStorage` key=`__app_food_cart`，存储未提交的购物车商品 | 初始为空 |
| 飞书消息发送 | real-plugin | capabilityClient 调 `feishu-order-notify` 实例，传入订单信息与接收人标识，发送对应状态的通知消息 | 失败提示（toast "飞书通知发送失败，请检查配置"） |
| 厨师操作（开始制作/完成） | local-persist | 更新 localStorage 中订单状态 + 触发飞书消息插件 | 操作成功 toast + 订单状态实时更新 |

> 类型选择 + 兜底约束见上方"数据来源声明方法论"段（含「插件规划」时对应行 MUST type=`real-plugin` + mock 兜底=无/失败提示）。

---

## 功能列表

### 菜单/下单页 (`/`)

- **页面目标**: 用户浏览菜单、选择商品、提交订单并收到飞书确认通知
- **功能点**:
  - **菜单浏览与分类筛选**: 左侧/顶部分类标签，点击切换展示对应菜品；菜品卡片含图片、名称、价格、加减按钮
  - **购物车管理**: 右侧滑出/固定购物车面板，展示已选商品、数量增减、小计、合计；支持清空购物车
  - **提交订单**（操作型功能点，5 元素）:
    - 触发: 购物车底部"提交订单"按钮
    - 交互: 点击后弹出确认 Dialog（展示订单明细 + 联系信息输入 + 确认按钮）
    - 提交: 创建订单（生成订单号、状态=pending、时间戳）→ 写入 localStorage → 调用飞书消息插件分别通知用户和厨师
    - 反馈: toast.success("下单成功，飞书通知已发送") + Dialog 关闭 + 购物车清空 + 跳转到订单详情页
    - 数据契约: IOrder 必须含 id / items[] / totalAmount / status / createdAt / customerName / customerFeishuId / chefFeishuId
  - **订单状态查看入口**: 顶部"我的订单"快捷入口，展示最近订单状态

### 厨师工作台 (`/kitchen`)

- **页面目标**: 厨师查看待制作订单，标记开始制作和完成，操作后自动飞书通知用户
- **功能点**:
  - **订单看板（三列看板）**: 待制作 / 制作中 / 已完成 三列，订单卡片按状态分列展示，含订单号、菜品明细、下单时间
  - **开始制作**（操作型功能点，5 元素）:
    - 触发: "待制作"列订单卡片上的"开始制作"按钮
    - 交互: 点击后弹出确认 Dialog（"确认开始制作此订单？"）
    - 提交: 更新订单 status=cooking / startedAt=now → 写入 localStorage → 调用飞书消息插件通知用户"您的订单已开始制作"
    - 反馈: toast.success("已开始制作，用户已收到飞书通知") + 订单卡片从"待制作"移动到"制作中"列
    - 数据契约: IOrder 必须含 status 枚举 `pending | cooking | done` + startedAt + doneAt 时间戳
  - **完成制作**（操作型功能点，5 元素）:
    - 触发: "制作中"列订单卡片上的"完成"按钮
    - 交互: 点击后弹出确认 Dialog（"确认订单已制作完成？"）
    - 提交: 更新订单 status=done / doneAt=now → 写入 localStorage → 调用飞书消息插件通知用户"您的订单已制作完成，请取餐"
    - 反馈: toast.success("已完成制作，用户已收到飞书通知") + 订单卡片从"制作中"移动到"已完成"列
    - 数据契约: status 字段支持 done 状态 + doneAt 时间戳
  - **订单详情查看**: 点击订单卡片展开/跳转详情，查看完整菜品明细和时间线

### 订单详情页 (`/order/:id`)

- **页面目标**: 查看单个订单的完整信息和状态流转历史
- **功能点**:
  - **订单信息展示**: 订单号、状态（带彩色标签）、下单时间、菜品明细、总金额
  - **状态时间线**: pending → cooking → done 三节点时间轴，展示各状态变更时间
  - **通知记录**: 展示该订单触发的飞书消息记录（发送时间、接收方、消息内容摘要）

---

## 数据共享配置

| 存储键名 | 数据说明 | 使用页面 |
|---------|---------|---------|
| `__app_food_orders` | 订单列表，类型为 `IOrder[]` | 菜单下单页、厨师工作台、订单详情页 |
| `__app_food_cart` | 当前购物车，类型为 `ICartItem[]` | 菜单下单页 |
| `__app_food_menu` | 菜单商品数据，类型为 `IMenuItem[]`（只读，来自 data.ts） | 菜单下单页 |

```ts
interface IMenuItem {
  id: string;
  name: string;
  price: number;
  category: string;
  image?: string;
  description?: string;
  source: 'mock';
}

interface ICartItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
}

type OrderStatus = 'pending' | 'cooking' | 'done';

interface IOrder {
  id: string;
  items: ICartItem[];
  totalAmount: number;
  status: OrderStatus;
  customerName: string;
  customerFeishuId: string;
  chefFeishuId: string;
  createdAt: number;
  startedAt?: number;
  doneAt?: number;
  notifications: INotificationRecord[];
  source?: 'mock';
}

interface INotificationRecord {
  id: string;
  orderId: string;
  triggerStatus: OrderStatus; // 触发通知的订单状态
  receiver: 'customer' | 'chef';
  message: string;
  sentAt: number;
  success: boolean;
}
```

---

## 飞书消息通知场景定义

| 触发时机 | 通知接收方 | 消息模板（示例） | 关联订单状态 |
|---------|-----------|----------------|-------------|
| 用户提交订单 | 厨师 | 【新订单提醒】订单号 #{orderId}\n顾客：{customerName}\n菜品：{itemSummary}\n金额：¥{totalAmount}\n请及时处理 | pending |
| 用户提交订单 | 用户 | 【下单成功】订单号 #{orderId}\n您的订单已提交，正在等待厨师接单\n共 {itemCount} 件商品，合计 ¥{totalAmount} | pending |
| 厨师开始制作 | 用户 | 【制作中】订单号 #{orderId}\n厨师已开始为您制作，请耐心等待\n预计 10-15 分钟后可取 | cooking |
| 厨师完成制作 | 用户 | 【可取餐】订单号 #{orderId}\n您的订单已制作完成，请前往取餐台凭取餐号取餐\n取餐号：{orderId后4位} | done |

-------

<scene_type>prototype-app</scene_type>

# UI 设计指南

## 1. 设计推导依据

- **参考意图**: Free —— 无参考材料，按餐饮下单通知语义自主设计
- **核心情绪 / 应用类型**: 餐饮点单工具——下单、制作、完成全链路的即时通知，清晰、温暖、可信赖
- **独特记忆点**: 订单状态用「餐饮制作进度条 + 飞书通知图标联动」表达，每个状态变化都有对应的厨师/用户通知视觉暗示

## 2. Art Direction

- **方向名**: 暖食轻量工具
- **Design Style**: Soft Blocks 柔色块 + Flat 扁平清晰 —— 适合餐饮场景的温度感，同时保持工具类应用的操作效率
- **DNA 参数**: 圆角 soft（rounded-lg/xl）/ 阴影 subtle（shadow-sm）/ 间距 standard（gap-4/p-6）/ 字体方向圆润无衬线 / 装饰手法用柔和渐变状态条
- **应用类型**: Workflow —— 下单 → 通知 → 制作 → 完成的线性任务流布局

## 3. Color System

**色彩关系**: 暖橙主色 + 米白背景 + 同色系浅橙反馈底 + 深墨文字
**配色设计理由**: 暖橙代表食物、温度和即时通知，契合餐饮下单场景；米白底降低视觉疲劳，适合订单列表长时间浏览；浅橙作为 hover/选中反馈，保持色系统一。
**主色推导**: 从「原·缘」餐饮品牌语义出发，选择 HSL 24° 附近的暖橙作为主色，明度 55% 保证在白底上的可读性与品牌识别度，饱和度 75% 提供足够活力但不刺眼。
**使用比例**: 60% 中性（米白/米灰/墨色）/ 30% 辅助（浅橙、浅米灰卡片底）/ 10% primary（暖橙）；primary 仅用于主按钮、订单激活态、通知高亮，不与 tab/icon/边框共享。

| 角色 | CSS 变量 | Tailwind Class | HSL 值 | 设计说明 |
|---|---|---|---|---|
| bg | `--background` | `bg-background` | hsl(30 40% 98%) | 页面背景，暖米白，降低冷白的生硬感 |
| card | `--card` | `bg-card` | hsl(0 0% 100%) | 卡片、表单、弹层承载面，纯白增加层次 |
| text | `--foreground` | `text-foreground` | hsl(24 20% 18%) | 标题和正文，深棕灰而非纯黑，更暖 |
| textMuted | `--muted-foreground` | `text-muted-foreground` | hsl(24 10% 48%) | 占位符、说明、辅助元信息 |
| primary | `--primary` | `bg-primary` / `text-primary` | hsl(24 75% 55%) | 主交互、下单按钮、通知高亮、品牌锚点 |
| primaryForeground | `--primary-foreground` | `text-primary-foreground` | hsl(30 40% 98%) | primary 上的文字，暖白保证对比 |
| accent | `--accent` | `bg-accent` | hsl(30 60% 94%) | hover/focus 浅底、选中浅底、菜单项状态 |
| accentForeground | `--accent-foreground` | `text-accent-foreground` | hsl(24 30% 28%) | accent 上的文字，深于 textMuted |
| border | `--border` | `border-border` | hsl(30 20% 88%) | 输入框、卡片、菜单边界，暖灰 |

**语义色提示**: 
- 成功（制作完成/订单确认）：`hsl(142 55% 45%)`，三态 bg hsl(142 60% 95%) / border hsl(142 45% 80%) / text hsl(142 55% 38%)；饱和度与 primary 对齐（±15%），偏绿表达完成与安心
- 警告（待确认/制作中）：`hsl(38 85% 55%)`，三态 bg hsl(38 80% 95%) / border hsl(38 70% 80%) / text hsl(38 80% 40%)；与 primary 同暖色系，仅色相偏移
- 错误（取消/异常）：`hsl(0 70% 55%)`，三态 bg hsl(0 70% 96%) / border hsl(0 60% 85%) / text hsl(0 70% 45%)；饱和度与 primary 对齐，避免刺眼红

## 4. 字体与节奏

- **font-display**: Noto Sans SC —— 中文清晰圆润，匹配餐饮暖调气质，标题加粗建立层级
- **font-body**: Noto Sans SC —— 正文/订单信息统一字体，保证阅读效率和跨平台一致性
- **字号**: H1 text-4xl；H2 text-xl；body text-base；muted text-sm
- **圆角**: 大 —— rounded-lg 卡片 / rounded-xl 主按钮，呼应食物的柔和感与亲和力

## 5. 全局布局契约

- **Reference Layout Use**: 按需求结构推导（下单页 + 订单列表 + 厨师端状态页 + 通知配置页）
- **Page / Section Order**: 首页（菜单/下单）→ 订单确认 → 订单列表（用户视角）→ 厨师工作台（接单/制作/完成）→ 通知设置
- **Standard Content Zone**: Tool max-w-4xl + `mx-auto`，适合表单和订单卡片展示
- **Shell / Frame Alignment**: 同宽 —— 内容容器与顶部导航/底部操作栏共享同一 max-w 边界
- **Padding & Rhythm**: `px-4 md:px-6 py-8 md:py-12`，区块间距以 8px 倍数递增
- **Full-bleed Zones**: 底部固定操作栏（下单按钮）、顶部通知横幅可全宽，内部内容仍受 max-w 约束
- **Local Narrowing**: 下单表单、通知设置页可收窄至 `max-w-xl`，聚焦操作
- **Overflow Strategy**: 订单列表横向状态时间轴使用 `overflow-x-auto`，菜单分类标签横向滚动
- **Flexibility Boundary**: 允许移动端卡片内边距和按钮尺寸微调；不允许修改主色、圆角系统和状态色语义

## 6. 视觉与动效

- **装饰**: 柔和渐变状态条、微食物图标点缀
- **阴影/边界**: 轻 —— 卡片 shadow-sm，主按钮 subtle 内阴影，边界为主分隔方式
- **动效**: 克制 —— hover 背景色淡入（150ms），状态切换滑动过渡（200ms），通知到达轻微上浮 + 渐显

## 7. 组件原则

- 按钮、菜单、卡片必须有 Default / Hover / Active / Focus / Disabled 五态
- Primary 承担「下单」「开始制作」「完成」等关键行动
- 订单卡片用左侧色条 + 状态标签表达进度，不用纯颜色，加文字+图标双编码
- 通知组件（飞书通知提示）用飞书蓝灰 + 暖橙高亮，与整体暖调协调
- 加载与空状态用食物/餐具线性插画延续风格，不回退到默认 shadcn 样式

## 8. Image Direction

- **Image Role**: 空状态插画 / 通知图标辅助视觉
- **Image Art Direction**: 简约线性插画风格，暖色调，构图居中，主体为简化的餐盘、餐勺、厨师帽或飞书消息气泡轮廓，线条圆润，少量暖橙填充，背景透明，适合嵌入卡片和空状态页面
- **Image Prompt Keywords**: 极简线性插画, 暖色调, 餐盘与筷子, 厨师帽, 消息气泡, 圆润线条, 暖橙色点缀, 透明背景, 干净留白, 餐饮主题
- **Image Avoidance**: 避免写实食物照片、卡通拟人厨师、油腻高饱和美食图、商务人物素材、3D 渲染图标

## 9. Anti-patterns

- **Split personality**: 下单页用暖橙、厨师端突然变蓝绿；全站共享同一暖橙主色系统
- **Phantom tokens**: 编造不存在的 CSS 变量；只使用已定义 9 角色 + 语义色
- **Default SaaS drift**: 回到默认蓝按钮 + 灰卡片；用暖橙 + 米白的餐饮语义塑造界面
- **Invisible interaction**: 做了 hover 丢了 focus-visible；所有可交互元素必须有清晰键盘焦点环
- **Mono-hue tyranny**: 主色铺满按钮、tab、icon、边框、链接、通知；primary 仅用于 CTA 和关键状态，其余交 accent/中性色
- **Status color drift**: 成功/错误色饱和度远高于主色；语义色饱和度与 primary（75%）对齐 ±15%