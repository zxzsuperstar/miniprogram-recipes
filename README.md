# 我的菜谱小程序

这是一个用于记录自己做过的菜、配料、步骤和下次改进的微信小程序框架。

## 技术栈

- 原生微信小程序
- TypeScript
- 本地存储 `wx.setStorageSync`

## 页面

- `miniprogram/pages/index/index`：菜谱首页、搜索、分类、今日灵感
- `miniprogram/pages/edit/edit`：新增/编辑菜谱
- `miniprogram/pages/detail/detail`：菜谱详情、复制配料、删除
- `miniprogram/pages/ingredients/ingredients`：配料索引
- `miniprogram/pages/sync/sync`：局域网同步

## 打开方式

1. 安装微信开发者工具。
2. 选择“导入项目”。
3. 项目目录选择 `D:\wechat`。
4. AppID 可以先选择“测试号”或使用游客模式。
5. 导入后即可在模拟器里新增菜谱。

## 上传和提交

微信上传只会打包 `miniprogram/` 里的小程序代码。

GitHub 提交时，`.gitignore` 会忽略：

- 个人菜谱数据和照片：`server/recipes-data/`
- 服务器运行日志和 pid
- 微信开发者工具个人配置：`project.private.config.json`
- `sourcemap.zip`
- `node_modules/`

## 后续可以加的功能

- 微信云开发同步
- 菜谱图片上传到云存储
- 按现有配料推荐菜
- 常做菜收藏
- 做菜日期历史记录

## 局域网同步服务器

电脑可以作为菜谱服务器，数据会保存在 `server/recipes-data`。小程序代码已单独放在 `miniprogram/`，不会和服务器菜谱图片混在一起上传。

启动服务器：

```powershell
node server/server.js
```

也可以直接双击桌面的“菜谱同步服务器”快捷方式，或双击项目里的 `启动菜谱服务器.cmd`。

- 第一次双击：启动服务器
- 再次双击：关闭服务器

启动后终端会显示类似：

```text
http://192.168.1.20:8787
```

服务器也会把建议填写的地址写入 `server/server-address.txt`。

手机和电脑连同一个 Wi-Fi 后，在小程序“同步”页填写这个地址，然后点击“检查同步”。

如果地址经常变化，原因通常是路由器重新给电脑分配了局域网 IP。可以优先尝试 `server/server-address.txt` 里的电脑名地址；如果手机无法解析电脑名，建议在路由器管理后台给这台电脑设置 DHCP 地址保留，让它固定使用同一个 `192.168.x.x` 地址。

同步状态：

- 未上传：本地有，电脑服务器没有
- 本地较新：本地更新时间比服务器新
- 可下载：服务器有新菜谱，或服务器版本更新
- 已同步：两边更新时间一致

菜谱在电脑上会保存为以菜名开头的文件夹，例如：

```text
server/recipes-data/recipes/番茄炒蛋_recipe-xxx/
  recipe.json
  cover.jpg
```

小程序首页支持下拉自动同步，会自动下载服务器上新增或更新的菜谱。

这个局域网方案适合自用和开发调试。正式发布小程序时，微信会要求合法域名和 HTTPS，家用电脑直连会比较麻烦。
