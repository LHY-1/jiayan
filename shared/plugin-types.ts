// ---- plugin:feishu-order-notify ----
// ============================================================
// 插件 feishu-order-notify (餐饮订单状态变更飞书通知) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export interface FeishuOrderNotifyInput {
  /** 接收人用户ID列表 */
  receiverIds: string[];
  /** 消息标题 */
  title: string;
  /** 消息内容 */
  content: string;
}

/**
 * capabilityClient.load('feishu-order-notify').call<FeishuOrderNotifyOutput>('send_feishu_message', input)
 * 直接返回此类型，无 .data 包装，直接解构使用：
 * const { success } = result;
 * 返回值形如：
 *   {"success":false}
 */
export interface FeishuOrderNotifyOutput {
  /** [object Object] */
  success: boolean;
}
// ---- end:feishu-order-notify ----