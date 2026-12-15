# Speaker script

Target: 8 to 10 minutes. The text is spoken by the presenter and shown in the notes panel.

## 01 Title
Target: 20 seconds

Good morning, everyone, and thank you for your time.

My talk is about one simple question: can a few sensors tell us how warm it is where passengers sit on a bus?

I will define the problem, show four challenges and our answers, and finish with three requests.

## 02 Can a few sensors tell us?
Target: 60 seconds

Let me start with a video. This is the inside of a bus. The colours show the air temperature. Blue is 18 degrees, and red is 28 degrees.

There is a driver and six passengers. It is 35 degrees outside, and the air from the vents is 18 degrees.

Now look at the table. These numbers are not measurements. They come from computational fluid dynamics, or CFD, a physics simulation of air and heat. Near the driver's head, the air is 23 degrees. At the middle door, it is 21.7. Airspeed changes even more. Near the driver it is 0.32 metres per second. At the rear seat, the air is almost still.

So if we had only one sensor, the answer would depend on where we put it. One reading cannot describe the whole cabin.

## 03 The problem
Target: 60 seconds

So what problem do we need to solve?

On the left is what we have: a few sensor readings and the air-conditioning settings. On the right is what we need: the temperature in every zone, and a warning when the estimate may be wrong.

The planned users are bus operations staff. The map shows them which zone to check. They accept or reject each alert. The system does not act by itself.

What counts as success? We must beat three simple methods: the nearest sensor, the average of the sensors, and the model without correction. One thing is still open: the largest error we can accept. I will come back to this at the end.

We do not claim passenger comfort, energy savings, or automatic control.

## 04 Four challenges
Target: 50 seconds

This sounds simple, but four things make it hard.

First, we have few sensors, and each one measures only one point. So we simulate the air, and every point gets a value.

Second, simulation is slow. One room case takes about two hours. So we train an AI model to draw a new map in seconds.

Third, sensors have errors. A wrong reading can make the map worse. So we calibrate first.

Fourth, passengers move, and their heat moves with them. So we need to simulate them in other positions.

The blue boxes have results. The orange boxes still need proof. Let me take them one by one.

## 05 Answer 1: a map of every zone
Target: 60 seconds

Answer one: simulate the air. We put one bus case into a web page. You choose a zone, click the map, and read the temperature and airspeed.

Then we asked: can AI predict the whole cabin? We trained a model called PN on part of this case. It then predicted the full field, about 1.2 million points.

These two points were new to the AI. At both, its temperature was within 0.2 degrees of the simulation. Airspeed was less reliable. At the rear seat, the AI was more than five times too high.

There is a clear limit. This is the same weather and the same passengers. The AI has not predicted a new bus case. So, can AI map new cases, and do it fast?

## 06 Answer 2: use AI
Target: 65 seconds

Answer two: use AI for new cases. To test this, we need many simulations. We have only one for the bus, so we used our second project, GreenX. It is a simulated hotel room.

We have 75 simulations of this empty room. We used 51 to train the AI, 12 to tune it, and 12 to test it.

Look at the time column. CFD needs about two hours. The AI model called GINO needs about five seconds. PN needs about half a second.

The price is accuracy. GINO is closer to CFD, and PN is faster. To be fair, a simpler method called interpolation is the most accurate here. But it needs about four gigabytes of stored data.

Please remember: we compared with simulation, not with a real room, and this is not a bus. So hours become seconds. But what if a sensor is wrong?

## 07 Answer 3: calibrate first
Target: 60 seconds

Answer three: calibrate first. In the same room, we corrected the PN map with one or two simulated sensor readings.

With perfect readings, the average error becomes smaller, but by less than a tenth of a degree. Even then, two to five of the twelve test cases got worse.

Then we added a fixed error, called bias. The middle of the chart means no bias. As we move left or right, the bias grows. Above the zero line, the map improves. Below it, the map gets worse.

When the sensor is wrong by half a degree, the average benefit is gone, in all seven sensor layouts.

So before a sensor corrects the map, we must remove its fixed error. We have not tested a real sensor yet. That is why this answer still needs proof.

## 08 Answer 4: passengers move
Target: 50 seconds

The fourth challenge is still open: passengers move.

This is the only arrangement we have studied. There is a driver, four people standing in the middle, and two seated at the rear. Every person gives off heat. So when people move, the temperature map may change too. None of our AI models has seen this.

We propose two new simulations. In simulation A, six riders are at the front. In simulation B, the same six riders are at the rear. Everything else stays the same. So if the temperature changes, we know the reason.

Today, I cannot tell you how large the difference is. That is exactly what we want to find out.

## 09 Next step
Target: 75 seconds

So here is the plan. The web demo is done. Next come the two simulations.

Then we ask one question: is the difference larger than sensor noise? Sensor noise is the small random change in a reading.

If the answer is no, we stop and rethink. If the answer is yes, we go to a pilot with six sensors on one bus. Five feed the map. The sixth stays hidden from the model, to show us when the map is wrong.

Today, I ask you for three things. First, please approve the two bus simulations. Second, help us agree the largest error we can accept. Third, tell us your view on putting all six sensors on one bus first, instead of spreading them over three buses.

Let me go back to my first question. Can a few sensors tell us how warm it is where passengers sit? Possibly, once all four answers work together on a bus.

Thank you. I am happy to take your questions.
