from roads import *
from geometry import *
import collections,mapbox_vector_tile,struct
from pathlib import Path
from PIL import Image,ImageDraw
proj=pyproj.Transformer.from_crs(4979,4978,always_xy=True)
def convert(x,y):
 return ((np.array(proj.transform(x,y,np.zeros_like(x))).T-org)@rot.T)[:,[0,2]]
def local(points):
 x,y=np.asarray(points).T
 return np.round(convert(x,y)).astype(int).tolist()
