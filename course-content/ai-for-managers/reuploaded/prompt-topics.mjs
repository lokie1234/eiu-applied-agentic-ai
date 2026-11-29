// Only these presentation tokens vary. Authentication, storage and workflow stay shared.
export function topicPromptParts(template, values, baseline) {
  const parts=[];
  const token=/\{\{([a-zA-Z]+)\}\}/g;
  let cursor=0,match;
  while((match=token.exec(template))!==null){
    if(match.index>cursor)parts.push({text:template.slice(cursor,match.index),changed:false});
    const key=match[1];
    if(!Object.hasOwn(values,key)||!Object.hasOwn(baseline,key))throw new Error('Unknown prompt topic token: '+key);
    parts.push({text:values[key],changed:values[key]!==baseline[key]});
    cursor=token.lastIndex;
  }
  if(cursor<template.length)parts.push({text:template.slice(cursor),changed:false});
  return parts;
}

export function resolveTopicPrompt(template, values, baseline) {
  return topicPromptParts(template,values,baseline).map(part=>part.text).join('');
}
