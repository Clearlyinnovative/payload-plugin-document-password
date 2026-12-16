import { Composition, Still, registerRoot } from 'remotion'
import { Walkthrough, Thumbnail } from './Video.jsx'
import tl from './timeline.json'

const Root = () => (
  <>
    <Composition id="Walkthrough" component={Walkthrough} durationInFrames={tl.total} fps={tl.fps} width={1920} height={1080} />
    <Still id="Thumbnail" component={Thumbnail} width={1280} height={720} />
  </>
)
registerRoot(Root)
