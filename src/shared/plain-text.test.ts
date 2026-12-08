import { describe, expect, it } from 'vitest';
import { toPlainText } from './plain-text.ts';

describe('toPlainText', () => {
  it('去掉加粗星号（实测：「你的大西瓜叫**阿黄**呀」）', () => {
    expect(toPlainText('你的大西瓜叫**阿黄**呀，要去的是**青岛**')).toBe('你的大西瓜叫阿黄呀，要去的是青岛');
  });
  it('流式发到一半只有半边星号也去掉（只在流式帧里去掉，最终消息不动）', () => {
    expect(toPlainText('你的大西瓜叫**阿', true)).toBe('你的大西瓜叫阿');
    // 最终消息里落单的 ** 是正文（用户 2026-12-08 实测：「**」被吃掉读不通），保留
    expect(toPlainText('你的大西瓜叫**阿')).toBe('你的大西瓜叫**阿');
    expect(toPlainText('写「**」会原样显示')).toBe('写「**」会原样显示');
  });
  it('标题去掉记号；分隔线换成空行；引用保留', () => {
    expect(toPlainText('## 今天吃什么\n> 主人说的\n---\n吃面')).toBe('今天吃什么\n> 主人说的\n\n吃面');
  });
  it('代码块：去掉围栏，缩进和换行原样保留', () => {
    expect(toPlainText('```python\ndef hello():\n    print("hi")\n```')).toBe('def hello():\n    print("hi")');
  });
  it('列表：* / + 换成 •，- 和数字不动', () => {
    expect(toPlainText('* 苹果\n+ 香蕉\n- 西瓜\n1. 第一')).toBe('• 苹果\n• 香蕉\n- 西瓜\n1. 第一');
  });
  it('代码块去掉围栏、保留代码；行内代码去掉反引号', () => {
    expect(toPlainText('看这个：\n```js\nconst a = 2*3; // **不动**\n```\n用 `npm i` 装')).toBe(
      '看这个：\nconst a = 2*3; // **不动**\n用 npm i 装');
  });
  it('链接变成「文字（地址）」，文字就是地址时只留地址', () => {
    expect(toPlainText('看[这里](https://a.cn/x)和[https://b.cn](https://b.cn)')).toBe(
      '看这里（https://a.cn/x）和https://b.cn');
  });
  it('普通文字、单个星号、下划线不动', () => {
    const s = '2*3=6，__init__ 别动，啾～\n\n第二段';
    expect(toPlainText(s)).toBe(s);
  });
  it('空字符串原样返回', () => {
    expect(toPlainText('')).toBe('');
  });
});
