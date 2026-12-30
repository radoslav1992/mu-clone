# Where the models come from

`public/models/` holds four files that these scripts make. The game cannot draw anybody without them.

| File | What is in it | Made by |
| --- | --- | --- |
| `figures.bin` | Nine bodies on one mesh, their hands, feet and hair, a table of how far out each surface lies (armour is fitted to it), and a human skeleton | `topo.py`, `build.py`, `skel.py`, `addskel.py` |
| `faces.webp` | The faces and the strands of hair | `faces.py` |
| `things.bin` | 42 scanned objects such as rocks, trunks, barrels, doors, animal skulls and weapons, thinned to between 200 and 3,000 triangles | `fetch.py`, `pack.py` |
| `things.webp` | One shared picture for all of them | `pack.py` |

Everything else, armour included, is still made in code when the game starts.

## Sources and licences

Every source is released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), which allows commercial use and asks for no credit. They get it here all the same.

- **MakeHuman**: the base mesh, its shape targets, the rig with its weights, and the hair and skin of the system asset pack. https://static.makehumancommunity.org
- **Blender Studio**: the realistic skeleton of the Human Base Meshes bundle, version 1.4.1. https://www.blender.org/download/demo-files/
- **Poly Haven**: the scanned objects. Their names are the keys of `WANT` in `pack.py`, and each has a page at `https://polyhaven.com/a/<name>`.

Add nothing here under another licence, and nothing taken from another game.

## Making them again

You need Python 3.11 with `bpy`, `numpy` and `pillow`. Put the sources in `art/sources/`, or point to them with `MH_DATA` (the MPFB2 data folder with `3dobjs`, `targets` and `rigs`) and `MH_ASSETS` (the unpacked system asset pack).

```sh
cd art
python topo.py                                   # thins the body once, for every shape of it
python build.py out/figures.raw                  # the nine bodies; their recipes are in bodies.py
python skel.py sources/human_base_meshes_bundle.blend out/figures.raw rift out/skel.npz
python addskel.py out/figures.raw rift out/skel.npz ../public/models/figures.bin
python faces.py sources/makehuman_system_assets_cc0 ../public/models/faces.webp .294 .70 .235
python fetch.py sources/polyhaven <name> <name>  # downloads scans by name
python pack.py sources/polyhaven ../public/models/things.bin ../public/models/things.webp
```

The same sources give the same files, byte for byte. To add somebody new, add a recipe to `bodies.py` and the name to `BodyId` in `src/gfx/figures.ts`. To add a scan, add it to `WANT` in `pack.py` and to `ThingId` in `src/gfx/things.ts`.
