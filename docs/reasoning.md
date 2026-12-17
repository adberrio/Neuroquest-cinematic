# How a picture analogy takes shape

[Watch locally](http://127.0.0.1:4111/) · [Task script](../src/core/reasoning.js) · [Research record](../data/evidence.json) · [Anatomical data](data.md)

A helmet protects a head. A sock often goes with a shoe, but a foot is what the shoe protects. The virtual participant picks the foot and the two pairs become visible together.

Each scene shows an interpretation of the reasoning involved in a choice. The presentation order and all apparent responses are scripted. The actor and the brain model are independent illustrations. No observer input is collected.

## The four stories

| First pair | New object | Alternative considered | Scripted completion | Relationship |
| --- | --- | --- | --- | --- |
| Helmet and head | Shoe | Sock | Foot | Protects a body part |
| Chalk and blackboard | Pencil | Book | Paper | Makes marks on a writing surface |
| Lid and jar | Cap | Clock | Bottle | Seals a container |
| Key and lock | Password | Keyboard | Account | Grants access |

The three stimulus pictures and four alternatives are present together. The first pair receives emphasis, then a plausible alternative, then the selected object. The hand reaches the response key at selection. The participant remains visible while the pair is completed. The picture row has no interactive hit areas in either viewer.

[Whitaker et al. (2018)](https://doi.org/10.1111/desc.12531) studied picture completion and semantic association. The analogy task required preserving a relation between pairs. The semantic comparison required finding an associate for one picture. Both involved identifying objects, retrieving meanings and selecting a response. The study allowed up to 10 seconds to respond. These illustrated examples use a slower, fixed pace for visitors. The extra BOLD interval has no counterpart as a reasoning stage in the experiment.

## What the literature supports

The labels refer to anatomical landmarks on an average brain. Each role can involve several interacting territories. These are broader than the functional regions studied in the cited papers. They do not encode experimental effect sizes, and absence of an illustration does not rule out a region's involvement.

| Concept | Illustrative landmark | Supporting evidence and limits |
| --- | --- | --- |
| Object recognition | Lateral occipital cortex on both sides | Whitaker et al. described inferior occipital responses during both tasks. The lateral parcel gives visual context. It differs from the medial occipital effect described in the task contrast. |
| Accessing object knowledge | Middle and inferior temporal gyri on both sides | Both conditions recruited temporal regions in Whitaker et al. [Lambon Ralph et al.](https://pubmed.ncbi.nlm.nih.gov/27881854/) discuss a wider semantic system. |
| Retrieving a relevant meaning | Left inferior frontal gyrus | Whitaker et al. linked developmental effects in anterior left inferior frontal cortex with controlled semantic retrieval. [Bunge et al. (2005)](https://pubmed.ncbi.nlm.nih.gov/15238433/) also examined retrieval in a verbal task. The large parcel is a landmark for a smaller functional territory. |
| Directing attention and comparing relationships | Inferior parietal and supramarginal parcels on both sides | Whitaker et al. found a stronger parietal response for analogies. The greater number of pictures and extra shifts of attention could contribute. See also [Parsons and Davies (2022)](https://pubmed.ncbi.nlm.nih.gov/35297092/). |
| Relating two pairs | Left frontal pole as a proxy for rostrolateral prefrontal cortex | [Hobeika et al. (2016)](https://pubmed.ncbi.nlm.nih.gov/27012301/) found consistent involvement across 27 experiments. Tests of two complete pairs can impose different integration demands from filling a missing item. |
| Considering competing responses | Right middle frontal gyri as a proxy for dorsolateral prefrontal cortex | Bunge et al. reported a profile consistent with response selection in a verbal experiment. Applying this idea to the choice scene is illustrative. |

Whitaker et al. did not report a stronger group prefrontal response for Analogy over Semantic. The cortical colors draw on several studies, including processes that can be shared by both tasks. A condition contrast can remove shared activity. These six examples therefore cannot be read as a thresholded map for the contrast.

## The layers and the clock

The five editorial boundaries fall at 0, 3.4, 7.4, 12 and 16 seconds of each 21-second trial. Processing can overlap. The timestamps provide consistent navigation and cannot establish how quickly real participants recognize, retrieve, compare or choose.

**Neural signals.** Each of six simulated inputs combines overlapping smooth bursts and small fluctuations. The same input modulates a local gold ripple, selected projections of sampled streamlines and the faster graph trace. Pulses use arbitrary directions and velocities. In Networks, the underlying curves show three sample families from HCP842 with an approximate transform to the anatomical reference. No effective or functional connectivity was estimated.

**Delayed BOLD.** Blood oxygen level dependent (BOLD) contrast in fMRI is an indirect consequence of changes in oxygenation, blood flow and blood volume. A neural event can precede a broader hemodynamic change by several seconds. Different people, tasks and brain regions can have different responses. See [Handwerker et al. (2004)](https://pubmed.ncbi.nlm.nih.gov/15050587/) and [Handwerker et al. (2012)](https://pubmed.ncbi.nlm.nih.gov/22366081/).

At 20 samples per model second, the renderer convolves each input with a causal two-lobe response. The kernel is zero before the input. For positive time in model seconds, it uses the following illustrative formula.

```text
h(t) = (t/5)^5 exp(5−t) − 0.135 (t/15)^15 exp(15−t)
```

The positive lobe peaks near five seconds for a brief input. A smaller late negative lobe models an undershoot. Each channel integrates the preceding 32 seconds of the repeating script, scaled for display. A previous trial's response can still be present at the start of the next. The current 21-second window scrolls left. The newest point sits at the right and the horizontal rule marks zero. Curve amplitudes are relative display units. The six-channel arithmetic mean is the default. Selecting a literature landmark shows its own signal. Neither replication label has an assigned curve.

**Limits of the picture.** The red wash shows the positive component of the delayed simulation and a small dimming indicates a negative value. The grayscale T1 slice bypasses the simulation. A section may not intersect the active landmarks. A person can keep inspecting a fixed slice, hemisphere or region while the script moves on.

## What the replication measured

[Alexander Berrio’s partial replication](https://github.com/adberrio/analogical-reasoning-fmri-replication) used 30 precomputed COPE4 images for a group one-sample t-test in SPM25. The contrast was **Analogy > Semantic**. Whole-brain voxel-level family-wise error correction used p < .05 and an extent threshold of zero. The analysis reused first-level contrasts and did not repeat the developmental analyses.

| Neuromorphometrics label | MNI coordinates (mm) | T(29) | Corrected p | Extent |
| --- | --- | ---: | ---: | ---: |
| Right precuneus | (2, −66, 50) | 7.47 | .003 | 5 voxels |
| Right cerebral white matter | (38, −66, 36) | 6.86 | .017 | 1 voxel |

![Original Mango figure with the corrected group result in three planes](../assets/research/mango_fwe.webp)

The precuneus peak is close to the midline. A one-voxel white-matter label cannot establish a tract, a mechanism or the direction of a signal. The analysis cannot separate all visual, attentional and relational demands. The corrected contrast supplies no stage timings. The [anatomical reference](data.md#empirical-research) is in a different space, so the original Mango figure and table carry the empirical result. The mint cortical parcel and the white-matter surface encompass much more tissue than either cluster. The hollow violet diamond locates white matter on the anatomical template. Marker size, color and placement carry no information about cluster extent, statistical strength or response timing. Neither study guide contributes to the model traces. The network mean continues to show the same six simulated cortical channels when a study name is selected.
