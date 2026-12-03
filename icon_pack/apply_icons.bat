@echo off
chcp 65001 >nul
rem Chay file nay tu thu muc goc D:\.GitHub\MindX_GV, voi goi icon_pack da giai nen vao icon_pack\
if not exist src\img\icons mkdir src\img\icons
copy /Y icon_pack\src\img\logo.svg src\img\logo.svg
copy /Y icon_pack\src\img\icons\*.png src\img\icons\
copy /Y icon_pack\src\favicon.ico src\favicon.ico
copy /Y icon_pack\src\favicon.png src\favicon.png
copy /Y icon_pack\src\sw.js src\sw.js
rem src\img\avt.jpg: giu neu app dang dung, xoa neu khong
echo Xong. Hay deploy lai va xoa cache trinh duyet.
tree /F src\img
