# GZ-F-004 · Cantonese Siu Mai · 干蒸烧卖

The English and Chinese text lives in `dist/scripts/siu-mai.js`. The original record is Guangzhou row 11 of 文化地图资料整理1.xlsx. The published year follows the municipal record. Panxi in Liwan is one documented serving location. The coordinates mark the photographer’s position, rounded to four decimals. Guangzhou’s entry Ⅷ–39 names Yuexiu as the reporting district and 广州包道品牌管理有限公司 as the safeguarding body. The exact origin date is left open.

## Photography

The three original JPEGs came from Wikimedia Commons. Each `-web.jpg` is a resized copy. Page crops and resized copies retain the respective licence below. The back cover credits the photographers and the bilingual screen reader transcript links to the originals and licences.

- `panxi.jpg` · [Panxi, Liwan](https://commons.wikimedia.org/wiki/File:GD_廣東_Guangdong_廣州_Guangzhou_荔灣區_Liwan_龍津西路_Longjin_West_Road_shop_泮溪酒家_Pan_Xi_Restaurant_點心_dim_sum_prawn_siu_mai_June_2025_R12S_08.jpg) by MeiOLA 2290 WMENSZ · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- `steamer.jpg` · [Prawn and pork siu mai](https://commons.wikimedia.org/wiki/File:Prawn-and-pork-siu-mai.jpg) by Sara McCleary · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- `three.jpg` · [Chinese Dim Sum Siu Maai 60401](https://commons.wikimedia.org/wiki/File:Chinese_Dim_Sum_Siu_Maai_60401.jpg) by PX404~commonswiki · [CC BY-SA 2.5](https://creativecommons.org/licenses/by-sa/2.5/)

## From observation to the module

Har Gow supplied the folder, paper, spine, page size and page numbers. Its sealed edge and Lüdagun’s spiral provided two ways to compare a food silhouette with a defining internal line. A slightly raised view shows both the filling and the gathered wrapper of siu mai. The overhead view loses the side folds and a level view hides the opening.

The first stage on page 07 is a detail from Panxi. The drawing in `line.svg` leaves out the basket and highlights. The colour blocks in `structure.svg` separate filling and wrapper. The grid in `construction.svg` locates the arcs and mirrored creases of `icon.svg` on the same 76 by 64 unit drawing. The central mark indicates exposed filling. Garnishes vary. Four fold lines are a visual simplification. The final 100 by 100 Pattern Lab SVG uses the collection’s shared scale and colour handling.

The 9 by 9 sampling windows on 490 pixel wide references give wrapper gold `#B38A2A` near (306,244) and prawn pink `#DEBE9C` near (281,208) in Panxi. The overhead garnish gives orange `#E17402` near (310,333). Pattern Lab supplements these with darker tones for contrast.

| Guangzhou columns | Record keys |
|---|---|
| A–I | element, city, place, coordinates, category, type, name, aliases |
| J–M | history, context, four, reason, heritage |
| N–R | foodType, ingredients, steps, occasion, variants |
| S–W | features, shape, structure, detail, texture |
| X–Z | colours, colourSource, palette |
| AA–AG | extraction, potential, forms, rules, level, compatibility, modules |

## Research

- [Guangzhou Daily · The Four Heavenly Kings](https://huacheng.gz-cmc.com/pages/2022/10/26/aef5cd36faa7424d86c1d57a637160bb.html)
- [Southcn · A Cantonese adaptation](https://culture.southcn.com/node_b02a77b893/8eaa689fbc.shtml)
- [Guangzhou · Tea house life](https://wglj.gz.gov.cn/ztmb/gzhyn/whgz/content/post_8832957.html)
- [Guangzhou · Eighth municipal register](https://igz.gzwxb.gov.cn/context/contextId/207487)
- [Culture Bureau · Safeguarding bodies, entry 25](https://wglj.gz.gov.cn/gzdt/wlzc/content/post_8716089.html)
- [Made With Lau · Shaping and steaming](https://www.madewithlau.com/recipes/siu-mai)
- [Saveur · Open-faced dumplings](https://www.saveur.com/article/Recipes/Siu-Mai/)

## Rebuild

From the repository root use macOS with Baskerville, the bundled Chinese fonts, Python with `fonttools[woff]` and Node 24. The artwork and photos are local. Keep the library source in `design-sources/library/glyphs.json` aligned with `icon.svg` if editing the drawing. Run the following commands to regenerate both grids, the normalized icon, the two covers, four spreads and Chinese text layers.

```sh
python3 scripts/prepare-library.py
python3 scripts/prepare-siu-mai.py
node tests/siu-mai.mjs
python3 tests/localization-assets.py
```

See `server/README.md` for the isolated browser test and hosted API release.
