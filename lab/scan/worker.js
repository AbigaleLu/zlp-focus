'use strict';
importScripts('../shared/model.js','./grid.js');
self.onmessage=({data})=>{
  for(let j=0;j<ScanGrid.N;j++)postMessage(ScanGrid.row(data,j));
};
