var e={getReleaseLine:e=>{let[t,...n]=e.summary.split(`
`).map(e=>e.trimEnd()),r=`- ${e.commit?`${e.commit.slice(0,7)}: `:``}${t}`;return n.length>0&&(r+=`
${n.map(e=>`  ${e}`).join(`
`)}`),r},getDependencyReleaseLine:(e,t)=>{if(t.length===0)return``;let n=e.map(e=>`- Updated dependencies${e.commit?` [${e.commit.slice(0,7)}]`:``}`),r=t.map(e=>`  - ${e.name}@${e.newVersion}`);return[...n,...r].join(`
`)}};export{e as default};