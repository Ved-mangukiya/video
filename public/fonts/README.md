# Bundled fonts

Every file is under the SIL Open Font License 1.1 (<https://openfontlicense.org>). The licence of each family is beside it as `OFL_<family>.txt`; `OFL.txt` covers the three bold Noto files that came first. The files are byte for byte what the official repositories serve: nothing is subset, converted or edited. Only the names of the variable files were shortened to `-VF.ttf`. Together they are 7.1 MB.

## What each family is for

| Slot in `branding.fonts` | Families | Used for |
|---|---|---|
| `body` | Noto Sans, Noto Sans Devanagari, Noto Sans Gujarati | captions, header, small text |
| `serifForm` | Noto Serif, Noto Serif Devanagari, Noto Serif Gujarati | headlines, and the print of the invented paper forms |
| `signageModern` | Anek Gujarati | shop boards made for Blender |
| `signageCivic` | Hind Vadodara | fields on the paper forms; hospital boards made for Blender |
| `displayRetro` | Shrikhand | tea and sweet shop boards made for Blender |

The boards for Blender come from `scripts/generate_signage_textures.py`. In Three.js every street and hospital sign uses the bold Noto Sans files.

Load the fonts with `useStudioFonts()` or `loadStudioFonts()` from `src/utils/loadFonts.ts`. The defaults are in `src/config/defaults.ts`. A config file can change `body` and `serifForm` for the text over the picture. Signs and paper forms name their fonts in the code, so the config does not change those. The page `FontStress-Portrait` or `FontStress-Landscape` shows every family with difficult letters.

**Names.** The three Noto Sans families are registered as `Studio Sans`, `Studio Sans Devanagari` and `Studio Sans Gujarati`. The plain names belong to the 3D signs, which register one bold file for weights 600 to 900 (`src/world/scans.ts`). Two faces under one name would make a shop sign depend on which file loaded first.

**Variable files.** Anek Gujarati is published only as a variable font, so that file is bundled and declared for weights 100 to 800. For Noto Sans, Noto Serif and their Devanagari partners the official slim variable file (400 to 700) replaces several larger ones. Weights above 700 are not included and show as 700.

## Files

| Family | CSS name | Version | Weight | File | Bytes | SHA-256 | Source |
|---|---|---|---|---|---|---|---|
| Noto Sans | Studio Sans | 2.015 | 400 to 700 (variable) | `NotoSans-VF.ttf` | 712460 | `fb53504de62e767a54695416123d68d67f71c9b69722175184ad56e7dd13547b` | [link](https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSans/unhinted/slim-variable-ttf/NotoSans%5Bwght%5D.ttf) |
| Noto Sans Devanagari | Studio Sans Devanagari | 2.007 | 400 to 700 (variable) | `NotoSansDevanagari-VF.ttf` | 275904 | `bf99bf762743ff3259e73196852520ab0ffe8d384238bff3e4806a84b981e972` | [link](https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSansDevanagari/unhinted/slim-variable-ttf/NotoSansDevanagari%5Bwght%5D.ttf) |
| Noto Sans Gujarati | Studio Sans Gujarati | 2.106 | 400 | `NotoSansGujarati-Regular.ttf` | 200704 | `9b5a7aaeeb649a2e75a49d8b006a1f87db1b61c0df3b001609f4e0725d88dbf6` | [link](https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSansGujarati/hinted/ttf/NotoSansGujarati-Regular.ttf) |
| Noto Sans Gujarati | Studio Sans Gujarati | 2.106 | 500 | `NotoSansGujarati-Medium.ttf` | 201304 | `28b9986004e60d073562ab1be7de208b6c890a48cbd1b661c322fff70817d025` | [link](https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSansGujarati/hinted/ttf/NotoSansGujarati-Medium.ttf) |
| Noto Sans Gujarati | Studio Sans Gujarati | 2.106 | 600 | `NotoSansGujarati-SemiBold.ttf` | 199728 | `aff71b4d505fe2cabcc69489960cdc1559745956c72fdc797b1941c43747c6f3` | [link](https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSansGujarati/hinted/ttf/NotoSansGujarati-SemiBold.ttf) |
| Noto Sans Gujarati | Studio Sans Gujarati | 2.106 | 700 | `NotoSansGujarati-Bold.ttf` | 201032 | `7c1da9cad53f83804a330bad413b015987f4b6520da54263b0e39b7b8736525b` | [link](https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSansGujarati/hinted/ttf/NotoSansGujarati-Bold.ttf) |
| Noto Serif | Noto Serif | 2.015 | 400 to 700 (variable) | `NotoSerif-VF.ttf` | 811080 | `9374c4d81d2e21b03ac03fbc165458e8cf63e434a44c82193aa0305d20dc1037` | [link](https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSerif/unhinted/slim-variable-ttf/NotoSerif%5Bwght%5D.ttf) |
| Noto Serif Devanagari | Noto Serif Devanagari | 2.006 | 400 to 700 (variable) | `NotoSerifDevanagari-VF.ttf` | 295436 | `3f197f51f354630db0011cd191f5eb48ab814a9af62b97e8c32aace82bc0de3c` | [link](https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSerifDevanagari/unhinted/slim-variable-ttf/NotoSerifDevanagari%5Bwght%5D.ttf) |
| Noto Serif Gujarati | Noto Serif Gujarati | 2.106 | 400 | `NotoSerifGujarati-Regular.ttf` | 146056 | `b8961ff6faf8e5561e3d0109953c4a9798e9bb8e8d48f66c3d1ef038fe45c940` | [link](https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSerifGujarati/hinted/ttf/NotoSerifGujarati-Regular.ttf) |
| Noto Serif Gujarati | Noto Serif Gujarati | 2.106 | 600 | `NotoSerifGujarati-SemiBold.ttf` | 148016 | `84fb6c79c1e03550d984d185ccd461be8c0517a2ba8f5dcbe50d23ffc8993f74` | [link](https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSerifGujarati/hinted/ttf/NotoSerifGujarati-SemiBold.ttf) |
| Noto Serif Gujarati | Noto Serif Gujarati | 2.106 | 700 | `NotoSerifGujarati-Bold.ttf` | 148572 | `85e32eec27cb59cb92e006f0d244241835cc341d51c87405c4796f4fe929c35c` | [link](https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSerifGujarati/hinted/ttf/NotoSerifGujarati-Bold.ttf) |
| Anek Gujarati | Anek Gujarati | 1.003 | 100 to 800 (variable) | `AnekGujarati-VF.ttf` | 1621452 | `7d68cf90804e69cd23717f9f5485f4ac10b660096ab0b406e86f32e09d96029b` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/anekgujarati/AnekGujarati%5Bwdth,wght%5D.ttf) |
| Hind Vadodara | Hind Vadodara | 1.001 | 400 | `HindVadodara-Regular.ttf` | 243376 | `064d35104e20e5508f2ed40d0634e30fb5f990aa011d884e0b4541c0fb9d881d` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/hindvadodara/HindVadodara-Regular.ttf) |
| Hind Vadodara | Hind Vadodara | 1.001 | 500 | `HindVadodara-Medium.ttf` | 241792 | `56da99a97ead900a1c4e260724637fcd8b20e8d7acfeb7045a246c8217f34bc1` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/hindvadodara/HindVadodara-Medium.ttf) |
| Hind Vadodara | Hind Vadodara | 1.001 | 600 | `HindVadodara-SemiBold.ttf` | 252704 | `f7c4250f6721f57ecc465ae4f0271518dd6e2fab01d673ece7acef8fd4a71fff` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/hindvadodara/HindVadodara-SemiBold.ttf) |
| Hind Vadodara | Hind Vadodara | 1.001 | 700 | `HindVadodara-Bold.ttf` | 251948 | `756fbdd4d4cbed464b148eda63b7008e4f2e06d8aa140d2b594402ee70aeba8c` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/hindvadodara/HindVadodara-Bold.ttf) |
| Shrikhand | Shrikhand | 1.001 | 400 | `Shrikhand-Regular.ttf` | 220804 | `8ba32f6d6a96fb8dbc92fc1acfbc4d2123d5348063d89b2c3dd784e7afcb81af` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/shrikhand/Shrikhand-Regular.ttf) |
| Noto Sans | Noto Sans (3D signs) | 2.015 | 600 to 900 | `NotoSans-Bold.ttf` | 631484 | `1df075a380fc7cb898acf64c1f7b3b4dd780de3caa860178bf929de35817a913` | [link](https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSans/hinted/ttf/NotoSans-Bold.ttf) |
| Noto Sans Devanagari | Noto Sans Devanagari (3D signs) | 2.007 | 600 to 900 | `NotoSansDevanagari-Bold.ttf` | 250176 | `6a09c8d797cfc803d32cdc731e809424d74cbaff59f503de34ade421a08e5bc2` | [link](https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSansDevanagari/hinted/ttf/NotoSansDevanagari-Bold.ttf) |

## Licence files

| File | SHA-256 | Source |
|---|---|---|
| `OFL_NotoSans.txt` | `cee9892f9f0cc8fe882c9e9537ee6a89621d86ee7ceaf70b02e2b2b1c25c061a` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/notosans/OFL.txt) |
| `OFL_NotoSansDevanagari.txt` | `a216f6f8d85c7228093e0ee5e258d9d377e6671f68acb4db1930b29583d0f331` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/notosansdevanagari/OFL.txt) |
| `OFL_NotoSansGujarati.txt` | `c0b88977aa18b5e4fd05d646d560da89fde61b6581fa4507cb00dd90bd1bf7d4` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/notosansgujarati/OFL.txt) |
| `OFL_NotoSerif.txt` | `cee9892f9f0cc8fe882c9e9537ee6a89621d86ee7ceaf70b02e2b2b1c25c061a` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/notoserif/OFL.txt) |
| `OFL_NotoSerifDevanagari.txt` | `a216f6f8d85c7228093e0ee5e258d9d377e6671f68acb4db1930b29583d0f331` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/notoserifdevanagari/OFL.txt) |
| `OFL_NotoSerifGujarati.txt` | `c0b88977aa18b5e4fd05d646d560da89fde61b6581fa4507cb00dd90bd1bf7d4` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/notoserifgujarati/OFL.txt) |
| `OFL_AnekGujarati.txt` | `de62be758bba267e653a5f457dfebb4680957e2c343eb3e7de15aff4746bed05` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/anekgujarati/OFL.txt) |
| `OFL_HindVadodara.txt` | `4b255eb44f613a8e426e195f0d0b7e10fcba1af7eb6047d9a7f4f3c449940e19` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/hindvadodara/OFL.txt) |
| `OFL_Shrikhand.txt` | `325e890b8b26fe0a683c3ba24c506d902bdd7034d9c47bd7fa2bb72b5433b9c9` | [link](https://raw.githubusercontent.com/google/fonts/main/ofl/shrikhand/OFL.txt) |

`NotoSansGujarati-Bold.ttf` is used twice: as weight 700 of `Studio Sans Gujarati`, and as `Noto Sans Gujarati` on the 3D signs.

Check the files with `shasum -a 256 public/fonts/*`. The licence texts name their authors, two of them with a public contact address. They have to stay as they are, so a search for email addresses in this folder will find them.
