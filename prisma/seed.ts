import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const SEED_USER_ID = process.env.SEED_USER_ID ?? "seed_user";
const WORD_BOOK_ID = "wb_001";
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

const RAW_WORDS = `
ability
abroad
accept
accident
achieve
across
action
active
activity
actor
actually
adapt
address
adult
advice
afford
afraid
after
afternoon
again
against
agency
agent
agree
air
airport
alarm
alive
allow
almost
alone
along
already
also
always
amazing
among
amount
ancient
animal
another
answer
anxiety
anyone
anywhere
apartment
apologize
appear
apple
apply
area
argue
around
arrange
arrival
article
artist
asleep
assist
attention
attitude
attract
audience
author
autumn
available
average
avoid
award
aware
awesome
background
balance
balloon
banana
bank
basic
battery
beach
beautiful
because
become
before
begin
behavior
behind
believe
belong
below
benefit
beside
better
between
beyond
bicycle
biology
birthday
blanket
border
borrow
bottle
bottom
brain
branch
brave
bread
break
breathe
bridge
bright
bring
brother
budget
build
burn
business
busy
camera
campus
cancel
candidate
careful
career
carry
center
century
certain
challenge
chance
change
charge
cheap
check
cheer
choice
choose
city
class
clean
clear
climate
close
coach
coast
collect
college
color
combine
comfort
common
communicate
community
company
compare
complete
computer
concern
condition
conference
confirm
connect
consider
contact
content
continue
control
conversation
cook
corner
correct
cost
cotton
could
country
course
cover
create
credit
culture
curious
current
customer
daily
damage
danger
data
daughter
decide
decision
deep
defend
degree
deliver
demand
depend
describe
design
detail
develop
dialogue
diet
difference
difficult
dinner
direction
discover
discuss
disease
distance
district
divide
doctor
document
dream
drink
driver
during
early
earth
easily
economic
education
effect
effort
either
electric
element
else
email
emotion
employ
encourage
energy
engine
enjoy
enough
enter
environment
equal
equipment
error
escape
especially
essential
estate
event
ever
exact
example
exchange
excited
exercise
exist
expect
experience
explain
express
extra
factor
family
famous
fashion
feature
federal
feedback
festival
field
figure
final
finance
finding
finish
fitness
flower
focus
follow
foreign
forest
forget
formal
forward
friend
future
garden
general
gentle
global
goal
government
grade
growth
guide
habit
happen
healthy
hearing
heart
helpful
history
holiday
honest
hospital
hotel
however
human
idea
identify
image
improve
include
increase
industry
influence
inform
inside
instead
interest
international
interview
introduce
invent
invite
island
issue
journey
judge
junior
knowledge
language
largely
leader
learn
leave
lecture
legal
lesson
letter
level
library
likely
listen
local
location
machine
maintain
major
manage
market
marriage
material
matter
measure
media
medical
meeting
member
memory
message
method
middle
minute
modern
moment
money
monitor
morning
mother
mountain
movement
museum
music
narrow
nation
natural
nearly
necessary
network
normal
notice
number
objective
observe
obtain
offer
office
often
online
opinion
opportunity
option
order
organize
original
outside
overall
owner
package
pain
paper
parent
partner
party
pattern
people
perfect
perform
period
person
phone
physical
picture
place
planet
plan
player
point
policy
popular
position
possible
practice
prepare
present
pressure
prevent
price
private
problem
process
produce
product
profile
program
project
promise
protect
provide
public
purpose
quality
quickly
quiet
rather
reach
reader
reason
receive
recent
recognize
record
reduce
reflect
region
regular
related
relax
remember
remove
report
request
require
research
resource
respect
respond
result
return
review
reward
right
risk
road
role
routine
safety
sample
science
season
second
section
secure
select
senior
sense
series
serious
service
session
settle
several
should
signal
simple
single
sister
situation
skill
social
society
solution
source
special
speech
spend
sport
standard
start
state
station
status
story
strategy
street
strong
student
study
subject
success
suggest
support
surface
system
table
talent
target
teacher
team
technology
tell
temporary
thankful
theory
therefore
thought
through
ticket
time
today
topic
total
tourist
toward
tradition
training
travel
treat
trend
trouble
trust
truth
typical
understand
unit
universe
update
useful
usual
value
various
vehicle
version
victory
village
visit
visual
voice
wait
walk
water
weather
website
welcome
western
window
within
wonder
worker
world
write
young
`;

const words = RAW_WORDS
  .split("\n")
  .map((word) => word.trim())
  .filter(Boolean)
  .map((word, index) => ({
    id: `w_${String(index + 1).padStart(4, "0")}`,
    text: word,
    lemma: word,
    level: index < 120 ? "A2" : index < 420 ? "B1" : "B2",
    phoneticIpa: null as string | null,
    frequencyRank: index + 1,
    definitionEn: `Core vocabulary term: ${word}`,
    definitionZh: `${word}（核心词汇）`,
  }));

async function main() {
  await prisma.user.upsert({
    where: { id: SEED_USER_ID },
    update: { name: "Seed User", status: "active", role: "admin" },
    create: {
      id: SEED_USER_ID,
      name: "Seed User",
      email: "seed@storylex.local",
      status: "active",
      role: "admin",
      emailVerifiedAt: new Date(),
    },
  });

  for (const email of ADMIN_EMAILS) {
    await prisma.user.upsert({
      where: { email },
      update: {
        role: "admin",
        status: "active",
      },
      create: {
        id: `admin_${email.replace(/[^a-z0-9]/g, "_")}`,
        email,
        name: email.split("@")[0] || "Admin",
        role: "admin",
        status: "active",
        emailVerifiedAt: new Date(),
      },
    });
  }

  await prisma.wordBook.upsert({
    where: { id: WORD_BOOK_ID },
    update: { name: "System Core B1-B2" },
    create: {
      id: WORD_BOOK_ID,
      name: "System Core B1-B2",
      description: "Built-in vocabulary book for StoryLex MVP.",
      isSystem: true,
    },
  });

  for (const word of words) {
    await prisma.word.upsert({
      where: { id: word.id },
      update: {
        text: word.text,
        lemma: word.lemma,
        level: word.level,
        phoneticIpa: word.phoneticIpa,
        frequencyRank: word.frequencyRank,
        definitionEn: word.definitionEn,
        definitionZh: word.definitionZh,
      },
      create: word,
    });

    await prisma.dictionaryEntry.upsert({
      where: {
        wordId_source: {
          wordId: word.id,
          source: "kaikki_open",
        },
      },
      update: {
        headword: word.text,
        phoneticIpa: word.phoneticIpa,
        partOfSpeech: null,
        definitionsEn: [word.definitionEn],
        definitionsZh: [word.definitionZh],
        examples: [],
        sourceUrl: "https://kaikki.org/dictionary/",
        sourceLicense: "CC BY-SA 3.0 and GFDL",
        isPrimary: true,
        lastSyncedAt: new Date(),
      },
      create: {
        id: `de_${word.id}`,
        wordId: word.id,
        source: "kaikki_open",
        headword: word.text,
        phoneticIpa: word.phoneticIpa,
        partOfSpeech: null,
        definitionsEn: [word.definitionEn],
        definitionsZh: [word.definitionZh],
        examples: [],
        sourceUrl: "https://kaikki.org/dictionary/",
        sourceLicense: "CC BY-SA 3.0 and GFDL",
        isPrimary: true,
      },
    });
  }

  await prisma.wordBookWord.createMany({
    data: words.map((word) => ({ wordBookId: WORD_BOOK_ID, wordId: word.id })),
    skipDuplicates: true,
  });

  console.log(`Seed completed. words=${words.length}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
