/**
 * Every interactive explorer, by component name (for MDX pages, which use them
 * as tags) and by /interactive page slug (for projects, which list slugs in
 * frontmatter and get the explorer embedded at the end of the page).
 */
import AcPower from './AcPower.astro';
import DistanceRelay from './DistanceRelay.astro';
import EconomicDispatch from './EconomicDispatch.astro';
import EqualArea from './EqualArea.astro';
import FourierPhasor from './FourierPhasor.astro';
import Harmonics from './Harmonics.astro';
import LoadFlow from './LoadFlow.astro';
import PVCurve from './PVCurve.astro';
import RampRate from './RampRate.astro';
import RelayGrading from './RelayGrading.astro';
import SymComponents from './SymComponents.astro';
import ZipLoad from './ZipLoad.astro';

export const WIDGETS = {
  AcPower,
  DistanceRelay,
  EconomicDispatch,
  EqualArea,
  FourierPhasor,
  Harmonics,
  LoadFlow,
  PVCurve,
  RampRate,
  RelayGrading,
  SymComponents,
  ZipLoad,
};

type Widget = (typeof WIDGETS)[keyof typeof WIDGETS];

export const EMBED: Record<string, Widget> = {
  'ac-power': AcPower,
  'distance-relay': DistanceRelay,
  'economic-dispatch': EconomicDispatch,
  'equal-area': EqualArea,
  'fourier-phasor': FourierPhasor,
  harmonics: Harmonics,
  'load-flow': LoadFlow,
  'pv-curve': PVCurve,
  'ramp-rate': RampRate,
  'relay-grading': RelayGrading,
  'symmetrical-components': SymComponents,
  'zip-load': ZipLoad,
};
