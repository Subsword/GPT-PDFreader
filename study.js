export const sections={summary:'一句话结论',confusion:'当时的疑点',concepts:'核心概念',formula:'关键公式',conditions:'适用条件',steps:'解题思路',pitfall:'易错点',doubt:'待核实'}
export function studyText(s){
 return Object.entries(sections).filter(([k])=>s?.[k]).map(([k,v])=>'**'+v+'**\n\n'+s[k]).join('\n\n')
}
