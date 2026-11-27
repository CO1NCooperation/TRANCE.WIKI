# Black Hole Recordings 厂牌检索

从 Black Hole Recordings 出发，发现自有品牌、子厂牌、分销或授权合作对象及历史关联。报告中的厂牌来源、关系证据和发行证据各自保留，便于更新 Wiki 前复核。

## 运行

在项目目录用 Node.js 22 或更新版本运行。可用 `--catalog` 对照 Wiki 导出的 JSON，或读取本地目录。

```powershell
node discovery/black-hole.mjs --catalog .local/catalog.json | Set-Content -Encoding utf8 .local/black-hole-discovery.json
```

线上模式读取官网厂牌目录并跟踪分页。官网访问失败或分页异常会在 `sources.official` 中显示 `incomplete`，报告继续使用随附的官网快照。离线复跑首轮数据时加 `--offline --as-of 2026-11-27`。若有供 MusicBrainz 联系的邮箱或项目网址，可加 `--musicbrainz-contact` 启用其关系查询。查询从 Black Hole Recordings 的 MBID 开始，沿正向的 imprint 和 ownership 递归，保留分销及再版关系、起止日期和厂牌 MBID。单次最多查询 150 个节点，输出失败和待查数量。[MusicBrainz API](https://musicbrainz.org/doc/MusicBrainz_API) · [限速说明](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting)

## 找全候选并确认关系

1. **先抓官网目录。** 逐页记录厂牌和链接，结合官网首页及新闻补充线索。目录中出现一项就记录为官网列出，再用详情页或公告确认关系。Black Hole 是官网明确描述的主 imprint，作为厂牌条目保留。Black Hole Recordings 则是本次检索的根节点。[目录第 1 页](https://www.blackholerecordings.com/labels) · [第 2 页](https://www.blackholerecordings.com/labels?page=2) · [第 3 页](https://www.blackholerecordings.com/labels?page=3) · [Black Hole 主 imprint](https://www.blackholerecordings.com/labels/black-hole)
2. **再查历史、二级厂牌和第三方合作。** 用 MusicBrainz 的厂牌关系和 Discogs 的 Parent Label / Sublabel 找候选。对每个分支，检索 `"<厂牌>" "Black Hole Recordings" sublabel`、`"<厂牌>" "Black Hole Recordings" distribution`、`"<厂牌>" "Black Hole Recordings" licensing`，再查看双方公告或带有明确发行角色的原版元数据。合作的年份、地区和涉及的目录应随原始证据记录。只有当来源明确写出隶属时，才把 Wiki 的 `parentId` 作为待确认的树结构变更。MusicBrainz、Discogs 和 Wiki 里的关系可作为待复核线索。[Black Hole 对自有厂牌及分销业务的说明](https://www.blackholerecordings.com/news/vacature-a-r-product-manager) · [MusicBrainz 关系定义](https://musicbrainz.org/relationships/label-label) · [Discogs 父子厂牌规则](https://support.discogs.com/hc/en-us/articles/360005055533-Database-Guidelines-19-Updating-A-Label-Profile)
3. **核对厂牌身份。** 用 Beatport 厂牌 ID、MusicBrainz MBID 或 Discogs 厂牌 ID 交叉核对。报告按规范化名称和已录入别名归并。名称匹配和 `wikiMatches` 都需要复核，同名厂牌或改名有歧义时保留各自的来源、目录号及外部 ID，确认后再添加别名。首轮把官网 Coldharbour 与 Wiki 的 Coldharbour Recordings 对照，Beatport 的 AVA Recordings (Black Hole) 对照至 AVA Recordings。[AVA 的 Beatport 厂牌页](https://www.beatport.com/label/ava-recordings-black-hole/43885)

## 判断 Trance 发行

从 Beatport 的厂牌曲目页及具体发行页采集发行署名、日期、目录号和风格，历史实体发行也可用具备厂牌署名及风格的 Discogs 发行页复核。将证据交给脚本自动判定。最近 365 天两笔以上独立发行标为 `recent_repeated`，一笔标为 `recent_single`，只有更早记录标为 `historical`。样本不足时显示 `insufficient`。同一发行在输入中既有 Trance 又有其他风格标记时保留冲突，等复核后再计数。风格接受 Beatport 的两类 Trance、Psy-Trance 及明确的 Trance 子风格。合集、DJ mix、再版和预发行日期不计入判定。适用的是对应版本的发行厂牌署名，分销、℗ 和 © 字段作为各自角色的线索。[Beatport 官方 Trance 分类说明](https://about.beatport.com/wp-content/uploads/sites/2/2023/05/Beatport-Trance-Genre-Launch.pdf)

### 补充证据

用 `--evidence 路径.json` 载入 JSON。顶层可填写 `aliases`、`relationships` 和 `releases`，字段示例见 [首轮数据](black-hole-seed.json)。关系支持 `imprint`、`subsidiary`、`distribution`、`licensing`、`partnership` 和 `reissue`。可选的 `begin`、`end`、`scope` 与 `authority` 会随证据保留。发行的 `id` 应在单一厂牌内代表同一份发行，优先用统一的目录号或固定的跨站映射，避免原版、Extended Mix 和重复页面被计为多个发行。暂未匹配到候选厂牌的发行留在 `unmatchedReleases`。

首版自动检索官网目录和可选的 MusicBrainz 关系，发行判定使用随附样本或导入证据。Beatport 和 Discogs 的全量数据接入尚未实现。定期比对报告中的厂牌名、关系来源与发行分类，优先复核新出现的厂牌和信息冲突。官网快照、站点目录和 Wiki 分支都是可补充的候选来源。报告需要经 Wiki 编辑流程复核后才能用于发布。

## 下载 Logo 和更新 Wiki

```powershell
node discovery/black-hole-logos.mjs
node discovery/black-hole-wiki.mjs local
```

下载脚本使用 `.local/black-hole-discovery.json`，从 Black Hole 官网的厂牌卡片和详情页匹配 Logo，核验图片格式后保存到 `.local/black-hole-logos/`。同目录的 `manifest.json` 记录图片网址、来源页、未匹配名单和错误。

导入脚本首次更新本地目录时保留一份原目录副本。它按已知 ID 或厂牌名补充检索记录，把官网 Logo 作为缺少自定义图片时的显示来源。官网目录关联可通过搜索 `Black Hole` 查看。站点发布使用 `node discovery/black-hole-wiki.mjs site <干净的 Sites 源码签出目录>` 生成静态数据和图片，再按该站点的现有权限发布。
