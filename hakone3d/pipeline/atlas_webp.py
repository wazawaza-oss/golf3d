from PIL import Image
im=Image.open('build/atlas.png').convert('RGBA'); im.save('dist/common/tree_atlas.webp',quality=70,alpha_quality=80,method=6); print(im.size)
