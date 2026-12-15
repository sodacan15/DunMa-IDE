DunMa is intended primarily for game designers who need to specify and test turn-based combat mechanics without writing engine code. Its sentence-like declarations let designers define units, abilities, and conflict rules directly, and its seeded execution and pre-runtime analysis let them reproduce battles and detect problematic trigger chains early. DunMa's secondary users are programmers, who can adopt a validated DunMa ruleset as an unambiguous specification, or embed the language's parser and resolution engine in their own projects, reducing the translation gap between design and implementation. 
Keywords (63)
Word
Token
Function
Where it is used
unit
UNIT
declares a character/enemy and opens its block
top level: unit Knight { ... }
template
TEMPLATE
declares a reusable base that a unit can inherit from
top level: template Grunt { ... }
extends
EXTENDS
attaches a unit to a template or another unit, inheriting its fields unless overridden
after the unit name: unit Goblin extends Grunt
stat
STAT
declares a numeric attribute (base, current, min, max)
unit or template body: stat hp = 40;
const
CONST
declares a named, immutable constant value
top level: const dec CRIT = 1.5;
status
STATUS
declares a reusable status-effect type (buffs, debuffs, crowd control)
top level: status poisoned { ... }
passive
PASSIVE
declares a rule that fires automatically when an event occurs
unit body: passive Thorns on damaged { ... }
ability
ABILITY
declares an action a unit can take once its unlock condition holds
unit body: ability Rally unlock when ... { ... }
view
VIEW
declares a named, reusable selector over a set of units
top level
setrule
SETRULE
declares a designer-authored combat-legality rule, checked statically or at runtime
top level: setrule NoOverheal { ... }
policy
POLICY
fixes how simultaneously-triggered rules are ordered
top level: policy { order: ...; }
battle
BATTLE
declares a battle, its teams, and its RNG seed
top level: battle Skirmish { ... }
team
TEAM
names one side's roster inside a battle
battle body: team A: Knight;
on
ON
connects a passive (or status handler) to the event it reacts to
passive P on damaged
when
WHEN
attaches a condition to a passive, status handler, or ability unlock
after the event, or after unlock
unlock
UNLOCK
introduces the condition that makes an ability available
ability A unlock when <cond>
priority
PRIORITY
sets an explicit numeric rank, used to break simultaneous-trigger ties
passive/ability header: priority 2
limit
LIMIT
caps how many times a passive may fire in one turn
passive header: limit 1 per turn
per
PER
pairs with limit and turn to form the bound limit N per turn
inside the limit clause
turn
TURN
names one bound in the limit N per turn phrase
inside the limit clause
turns
TURNS
names the duration unit in apply ID for N turns
inside apply
cost
COST
declares the resource an ability consumes to unlock
ability header: cost mp 4
for
FOR
introduces a duration on apply
apply poisoned for 3 turns
case
CASE
opens a one-level decision table
inside a passive/ability body
else
ELSE
the default branch of a case table
last branch of a case
resolve_targets
RESOLVE_TARGETS
declares whether an effect's target set locks in at declaration or re-evaluates live
effect field: resolve_targets: live;
category
CATEGORY
tags a status as buff, debuff, or neutral
status field: category: debuff;
reapply
REAPPLY
declares what happens when a status is applied again while already active
status field: reapply: refresh;
on_source_lost
ON_SOURCE_LOST
declares whether a status ends when its source unit leaves battle
status field: on_source_lost: cascade;
skips_turn
SKIPS_TURN
flags a status as crowd control that skips the afflicted unit's turn
status field: skips_turn: true;
forces_target
FORCES_TARGET
flags a status as forcing enemies to target the afflicted unit
status field
invariant
INVARIANT
states the condition a setrule enforces
setrule body: invariant: current <= max;
applies_to
APPLIES_TO
states which stat or field a setrule governs
setrule body: applies_to: hp;
deal
DEAL
deals damage to a target
effect: deal 2 to source;
heal
HEAL
restores hp to a target
effect: heal 5 to self;
modify
MODIFY
changes a stat's current value by a delta
effect: modify atk 4 on self;
apply
APPLY
attaches a declared status to a target
effect: apply poisoned for 3 turns
remove
REMOVE
detaches a status (by name or by category) from a target
effect
log
LOG
appends a line of text to the battle trace (no state change, no event)
effect: log "Rally!";
each
EACH
applies an effect to every member of a set in one statement
effect: deal 8 to each(...)
self
SELF
refers to the unit whose rule is executing
self.hp
target
TARGET
refers to the unit being acted upon
target.def
source
SOURCE
refers to the unit that caused the current event
source.atk
it
IT
refers to the set member currently being tested
inside a query predicate
order
ORDER
introduces the strategy list inside a policy block
order: priority, specificity;
seed
SEED
fixes a battle's RNG seed for reproducibility
battle body: seed 42;
run
RUN
resolves a battle (once, or repeatedly with times/sweep) and prints a trace
top level: run Skirmish;
check
CHECK
performs static analysis on a battle before it runs
top level: check Skirmish termination;
diff
DIFF
structurally compares two units or battles and runs a side-by-side sim
top level
preview
PREVIEW
dry-runs a unit's expected stats without running a battle
top level
sweep
SWEEP
runs run across a range of a stat's values to produce a balance curve
top level
times
TIMES
repeats a run or diff N times across seeds for aggregate stats
after run or diff
from
FROM
starts the numeric range in a sweep clause
sweep ... from 8 to 16
step
STEP
sets the increment in a sweep clause
sweep ... step 2
side
SIDE
returns a unit's base target set (its allies or enemies)
query expression
filter
FILTER
narrows a set to members matching a condition
query expression
pick
PICK
selects the extreme member of a set by a stat (min or max)
query expression
agg
AGG
aggregates a stat across a set (sum, avg, count, min, max)
query expression
combine
COMBINE
unions, intersects, or subtracts two sets
query expression
random
RANDOM
makes a seeded random pick from a set
query expression
in
IN
checks whether a unit is a member of a set
query expression
stacks
STACKS
reads a status's current stack count on a unit
query expression
group
GROUP
splits a set into clusters and returns the largest or smallest one
query expression

Reserved Words (41)
Word
Token
Function
Where it is used
int
RW_INT
integer data type
const declarations
dec
RW_DEC
decimal (fixed-point) data type
const declarations
bool
RW_BOOL
boolean data type
const declarations
str
RW_STR
string data type
const declarations
attacked
EVT_ATTACKED
event name: a unit was attacked
after on
damaged
EVT_DAMAGED
event name: a unit took damage
after on
healed
EVT_HEALED
event name: a unit was healed
after on
defeated
EVT_DEFEATED
event name: a unit's hp reached zero
after on
turn_start
EVT_TURN_START
event name: a unit's turn has begun
after on
turn_end
EVT_TURN_END
event name: a unit's turn has ended
after on
specificity
STRAT_SPECIFICITY
conflict strategy: the rule with more comparisons in its when fires first
order: list in a policy
declaration
STRAT_DECLARATION
conflict strategy: the rule declared earlier in the program fires first
order: list in a policy
recency
STRAT_RECENCY
conflict strategy: the rule activated most recently fires first
order: list in a policy
termination
QRY_TERMINATION
check kind: analyzes the triggering graph for possible infinite chains
check <battle> termination;
conflicts
QRY_CONFLICTS
check kind: analyzes rule ordering for unresolved ties
check <battle> conflicts;
balance
QRY_BALANCE
check kind: flags units that dominate the opposing side on every stat
check <battle> balance;
rules
QRY_RULES
check kind: lists every setrule and automatic clamp rule in effect
check <battle> rules;
base
FIELD_BASE
stat field: the value a stat was declared with
stat field access
current
FIELD_CURRENT
stat field: the stat's live, in-battle value
stat field access
min
FIELD_MIN
stat field: the lower clamp bound of a stat
stat field access
max
FIELD_MAX
stat field: the upper clamp bound of a stat
stat field access
allies
SIDE_ALLIES
selector mode for side: the acting unit's own team
argument of side
enemies
SIDE_ENEMIES
selector mode for side: the opposing team
argument of side
union
SET_UNION
set mode for combine: members of either set
argument of combine
both
SET_BOTH
set mode for combine: members of both sets (intersection)
argument of combine
minus
SET_MINUS
set mode for combine: members of the first set not in the second
argument of combine
sum
AGG_SUM
aggregate mode for agg: adds a stat across a set
argument of agg
avg
AGG_AVG
aggregate mode for agg: averages a stat across a set
argument of agg
count
AGG_COUNT
aggregate mode for agg: counts matching members of a set
argument of agg
largest
CLUSTER_LARGEST
cluster mode for group: returns the biggest cluster
argument of group
smallest
CLUSTER_SMALLEST
cluster mode for group: returns the smallest cluster
argument of group
buff
CAT_BUFF
status category: a beneficial effect
category: field, remove by category
debuff
CAT_DEBUFF
status category: a harmful effect
category: field, remove by category
neutral
CAT_NEUTRAL
status category: neither buff nor debuff
category: field
refresh
REAPPLY_REFRESH
reapply mode: re-applying a status resets its duration
reapply: field
stack
REAPPLY_STACK
reapply mode: re-applying a status adds another stack, up to a cap
reapply: field
ignore
REAPPLY_IGNORE
reapply mode: re-applying a status while active does nothing
reapply: field
cascade
SRCLOST_CASCADE
on_source_lost mode: the status ends when its source leaves battle
on_source_lost: field
persist
SRCLOST_PERSIST
on_source_lost mode: the status stays even if its source leaves battle
on_source_lost: field
at_declaration
RESOLVE_AT_DECLARATION
resolve_targets mode: the target set is locked in the moment it's declared
resolve_targets: field
live
RESOLVE_LIVE
resolve_targets mode: the target set is re-evaluated as resolution unfolds
resolve_targets: field

Logical Words, Booleans, and Noise Word (6)
Word
Token
Function
Where it is used
and
LOGIC_AND
logical conjunction, combines two Boolean conditions
when / unlock when conditions
or
LOGIC_OR
logical inclusive disjunction, combines two Boolean conditions
when / unlock when conditions
not
LOGIC_NOT
logical negation of a Boolean condition
when / unlock when conditions
true
BOOL_CONST
boolean constant
const bool, conditions: unlock when true
false
BOOL_CONST
boolean constant
const bool HARD_MODE = false;
to
NOISE_TO
noise word; makes effect statements read like English; carries no meaning
deal 2 to source;

Total scanner-recognized words: 110 (63 keywords + 41 reserved words + 6 logical/boolean/noise words)

BLANKS
White spaces (“ “) are necessary for separating identifiers, operators, delimiters, and
values.
o White spaces (“ “) should be placed after using reserved words and keywords.
o Multiple variable declaration and code lines can be written without the need for a new
line.
o Code blocks for conditional and iterative statements within brackets can also be written in
a single line.

