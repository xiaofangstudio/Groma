import { readFileSync, writeFileSync } from 'node:fs';

const root = 'C:/Users/ASUS/Documents/Groma/评论验收.groma';
const scene = JSON.parse(readFileSync(`${root}/scene.json`, 'utf8'));
scene.name = '评论验收';
scene.comments = [
  {
    id: 'cm-fixture-1',
    pageId: scene.pages[0].id,
    x: 300,
    y: 82,
    nodeId: 'cell-2',
    body: '这张卡片的标题和描述挤在一起了，拉开 8px 试试。',
    author: '小方',
    createdAt: '2026-12-06T04:50:00.000Z',
    resolved: false,
    replies: [
      {
        id: 'cm-fixture-reply-1',
        body: '收到，我先把行高调到 1.6。',
        author: '方方',
        createdAt: '2026-12-06T04:52:00.000Z',
      },
    ],
  },
];
writeFileSync(`${root}/scene.json`, JSON.stringify(scene));

const project = JSON.parse(readFileSync(`${root}/project.json`, 'utf8'));
project.name = '评论验收';
project.updatedAt = Date.now();
writeFileSync(`${root}/project.json`, JSON.stringify(project, null, 2));
console.log(root);
