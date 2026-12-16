"""Limited stdio MCP bridge for this project's local Blender, not a network listener."""
import asyncio, os, subprocess, sys
from pathlib import Path
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from mcp.server.fastmcp import FastMCP

root = Path(__file__).resolve().parents[1]
server = FastMCP('home-studio-blender')

@server.tool()
def blender_version() -> str:
    return subprocess.check_output(['blender','-v'],text=True).splitlines()[0]

@server.tool()
def generate_home(render: bool=False) -> str:
    """Rebuild the local shell, its .blend, GLB and optional two renders."""
    (root/'artifacts').mkdir(exist_ok=True)
    log=root/'artifacts/build.log'
    with log.open('w') as f:
        for cmd in [['node','model/compile.ts'],['blender','-b','-t','6','--factory-startup','--python-exit-code','1','-P','model/build.py']]:
            status=subprocess.run(cmd,cwd=root,env=dict(os.environ,RENDER=str(int(render))),stdout=f,stderr=subprocess.STDOUT)
            if status.returncode:
                raise RuntimeError(log.read_text()[-1500:])
    return (root/'artifacts/check.json').read_text()

async def run():
    params=StdioServerParameters(command=sys.executable,args=[str(Path(__file__).resolve())])
    async with stdio_client(params) as streams, ClientSession(*streams) as session:
        await session.initialize()
        print([t.name for t in (await session.list_tools()).tools],flush=True)
        for name,args in [('blender_version',{}),('generate_home',{'render':'--render' in sys.argv})]:
            response=await session.call_tool(name,args)
            print(response.content[0].text,flush=True)
            if response.isError: raise RuntimeError(name)

if __name__=='__main__':
    if '--run' in sys.argv: asyncio.run(run())
    else: server.run(transport='stdio')
