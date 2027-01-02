import json,urllib.request as u,os,sys,concurrent.futures as cf
H={'User-Agent':'asset-fetch'}
def api(x):return json.load(u.urlopen(u.Request('https://api.polyhaven.com/'+x,headers=H),timeout=60))
def dl(url,p):
    if os.path.exists(p) and os.path.getsize(p):return
    os.makedirs(os.path.dirname(p),exist_ok=True)
    for k in range(3):
        try:d=u.urlopen(u.Request(url,headers=H),timeout=120).read();open(p,'wb').write(d);return
        except Exception as e:err=e
    print('NG',url,err)
T='rectangular_facade_tiles rectangular_facade_tiles_02 concrete_wall_007 concrete_wall_006 brushed_concrete painted_concrete exterior_wall_cladding exterior_wall_cladding_02 exterior_wall_cladding_03 concrete_tile_facade japanese_wooden_wall painted_metal_shutter white_plaster_rough_01 beige_wall_001 worn_corrugated_iron box_profile_metal_sheet granite_tile_03 precast_concrete_wall square_tiled_wall grey_plaster_02 long_white_tiles dark_paneled_wood wood_floor large_grey_tiles terrazzo_tiles cotton_jersey denim_fabric_03 knitted_fleece polar_fleece fabric_leather_02 jersey_melange'.split()
Mo='metal_office_desk SchoolChair_01 SchoolDesk_01 Television_01 wooden_display_shelves_01 steel_frame_shelves_01 steel_frame_shelves_03 wooden_bookshelf_worn decorative_book_set_01 book_encyclopedia_set_01 potted_plant_01 potted_plant_02 potted_plant_04 pachira_aquatica_01 calathea_orbifolia_01 sofa_02 sofa_03 modern_arm_chair_01 modern_coffee_table_01 modern_coffee_table_02 dining_chair_02 dining_table round_wooden_table_01 bar_chair_round_01 wooden_stool_01 wooden_stool_02 hanging_industrial_lamp modern_ceiling_lamp_01 exterior_aircon_unit CashRegister_01 wine_bottles_01 long_life_food russian_food_cans_01 cardboard_box_01 plastic_crate_01 plastic_crate_02 plastic_bottle_gallon multi_cleaner_bottle all_purpose_cleaner bleach_bottle modern_wooden_cabinet hanging_picture_frame_01 hanging_picture_frame_02 fancy_picture_frame_01 desk_lamp_arm_01 classic_laptop binder_notebook tea_set_01 croissant hamburger_buns food_apple_01 food_kiwi_01 drawer_cabinet mounted_fluorescent_lights ceramic_vase_01 wooden_table_02 planter_box_01 shrub_02 throw_pillows_01 standing_picture_frame_01 wicker_basket_01 jacaranda_tree island_tree_02 tree_small_02 vintage_suitcase wall_clock mid_century_lounge_chair gallinera_chair side_table_01 wooden_lantern_01 brass_pot_01'.split()
J=[]
def t(n):
    f=api('files/'+n)
    if 'Diffuse' not in f:print('no tex',n,list(f)[:9]);return
    for k,s in(('Diffuse','d'),('nor_gl','n'),('Rough','r')):
        if k in f:J.append((f[k]['1k']['jpg']['url'],f'ph/t/{n}_{s}.jpg'))
def m(n):
    f=api('files/'+n)
    if 'gltf' not in f:print('no gltf',n);return
    f=f['gltf'];g=f.get('1k') or f[sorted(f)[0]];g=g['gltf']
    J.append((g['url'],f'ph/m/{n}/{n}.gltf'))
    for p,v in g['include'].items():J.append((v['url'],f'ph/m/{n}/{p}'))
with cf.ThreadPoolExecutor(8) as e:
    for r in list(e.map(lambda a:(a[0](a[1])),[(t,n) for n in T]+[(m,n) for n in Mo])):pass
    print(len(J));list(e.map(lambda a:dl(*a),J))
print('done')
