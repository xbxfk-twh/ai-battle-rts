@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul
set "one=%~f1"
set "two=%~f2"
pushd "%~dp0" || exit /b 1
set "out=%CD%\runs\match-%RANDOM%-%RANDOM%"
set "seed=%RANDOM%"
if not defined one (
  set "one=ember"
  set "two=tide"
  set "seed=52"
)
if not defined two goto train
echo 正在进行小、中、大图换边对战，共六局
node league.js duel "%one%" "%two%" --size all --seeds %seed% --out "%out%"
goto finish
:train
echo 正在用三名内置选手训练参数，再用不同的地图种子验证
node league.js train "%one%" --out "%out%"
:finish
if errorlevel 1 goto failed
echo 战报已保存到 "%out%\index.html"
if not defined PINEFRONT_NO_OPEN start "" "%out%\index.html"
popd
exit /b 0
:failed
echo 对战失败。请检查选手程序并确认已安装 Node.js 24。
if not defined PINEFRONT_NO_OPEN pause
popd
exit /b 1
