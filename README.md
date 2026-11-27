# Trance 厂牌图谱

公开页面展示 Trance 厂牌目录。正式站在 `/trance-wiki/` 提供静态页面，由 Nginx 把 `/trance-wiki/api/catalog` 转给只监听本机的 R2 目录服务。管理服务可在本机单独运行。

## 目录存储

R2 存储桶为 `trancelabelwiki`，对象为 `trance-label-atlas.json`。运行时从环境获取 `R2_ENDPOINT`、`AWS_ACCESS_KEY_ID` 和 `AWS_SECRET_ACCESS_KEY`。

- 运行 R2 只读接口时设置 `CATALOG_STORAGE=r2`，安装依赖并执行 `node public-catalog.mjs`。接口绑定 `127.0.0.1:8792`。
- 本机使用 `npm start` 启动前台和后台。使用 R2 时设置同一组环境变量。使用本地存储时，在 `.local/catalog.json` 放置目录 JSON。服务器默认绑定本机。
- Linux 正式部署的 systemd 单元和 Nginx 配置位于 `deploy/`。服务从权限为 `0600` 的 `/etc/trance-wiki-r2.env` 读取凭据。

Black Hole Recordings 厂牌发现、Logo 采集和目录导入见 [检索说明](discovery/README.md)。向 R2 合并时使用当前对象的 ETag 作条件写入，并回读验证。
