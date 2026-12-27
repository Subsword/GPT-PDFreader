const general='使用简洁中文和准确的数学符号。标题概括原问题，优先沿用已有目录。保留题设、公式与适用条件。只依据已收藏内容整理，缺少证据时标注待核实。'
const templates=new Map([
 ['概率论','按教材章节、数学概念和题型归类。保留上下标、条件顺序和积分范围，区分独立与互斥、条件概率与联合概率。计算题说明为什么选择该公式。'],
 ['数字电路与设计','按电路类型、逻辑功能和解题方法整理。保留有效电平、时钟边沿、逻辑表达式、状态转换条件及原图来源。区分同步与异步，图示不完整时不补猜波形。'],
 ['大学物理','按物理模型和基本定律整理。注明公式的物理意义、适用条件、单位、方向及正负号约定，区分相似公式的使用场景。']
])
export const defaults=key=>key?templates.get(key)||'':general
export function instructions(values,subject,temp){
 return [['全局',values.get('')??general],['学科',values.get(subject)??defaults(subject)],['本次',temp]].filter(t=>t[1]).map(t=>t.join(' · ')).join('\n')
}
