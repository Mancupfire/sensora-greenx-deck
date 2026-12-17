# Speaker script

Target: about 9 minutes (545 seconds). The text is spoken by the presenter and shown in the notes panel.

## 01 Title
Target: 30 seconds

Good morning, everyone, and thank you for your time.

Today I will talk about virtual sensing for a bus cabin: how we can know the air where passengers are, without putting a sensor there.

I will start with the problem and our objectives. Then I will explain the method and the key results, show how we can apply it, and finish with a demo on a bus.

## 02 The problem
Target: 55 seconds

Let me start with a simple question. If a bus has one temperature sensor, what does it tell us?

Here is our simulated bus, on a hot day, with a driver and six passengers. Near the driver's head, the air is 23 degrees. At the middle door, it is 21.7. That is 1.3 degrees of difference, inside the same bus, at the same time. The airflow changes even more. Near the driver, it is 0.32 metres per second. At the rear seat, the air is almost still.

So the answer depends on where we put the sensor. This also happens in buildings. In one office study, thermostats in different places differed by up to 2.4 degrees.

One sensor reads one place. But passengers are everywhere.

## 03 Virtual sensing and objectives
Target: 45 seconds

We could add more sensors. But every sensor costs money to install and maintain. And we cannot hang a sensor in the middle of the aisle.

So we use a virtual sensor. It is a model that estimates the air at a place where there is no real sensor.

We have three objectives. First, estimate temperature and airflow at any point in the cabin. Second, check how accurate this is, and whether it follows the physics. Third, build a framework that we can use for other spaces, and for control.

In this talk, I will show you what we have done for the first two, and our plan for the third.

## 04 Method 1: how it works
Target: 55 seconds

Here is the method, in four steps.

First, we simulate the air with computational fluid dynamics, or CFD. It solves the physics of air and heat. For one bus case, it gives us about 1.2 million points.

Second, we split the cabin and let the model learn. We cut the cabin into whole blocks of about half a metre. 70 percent of the blocks are the training set: the AI model learns from them. 15 percent are the validation set: we use them to choose the model. The last 15 percent are the test set: we use them only for the final score. So the model is tested only on blocks it never saw in training.

Third, the model, called PN, fills in the whole cabin. We give it the air-conditioning conditions and a position. It gives back the temperature and the airflow at that position. The full map takes about 0.2 seconds.

Fourth, a few real sensors will correct the map. This step is planned. There are no sensors on the bus yet.

## 05 Method 2: key results
Target: 120 seconds

So, does it work? I have two key results: accuracy and physics.

First, accuracy. We score on a held-out test set: blocks of the cabin that the model never saw in training. We limit data leakage in three ways. We split by whole blocks, not by random points. We drop training points within five centimetres of the held-out blocks. And we choose the model on the validation set, and score the test set once.

The metric is mean absolute error. The baseline fills in from the nearest training points, and its error is about 3.3 degrees. Our model is at about 1.2 degrees. That is more than 60 percent lower. So copying nearby points is not enough. For airspeed, the error goes down from 0.28 to 0.11 metres per second.

The model trained on only 70 percent of the blocks, but it rebuilt the general pattern of the whole cabin. This is the error map. Brighter means a larger error, so it shows us where to improve. An error of 1.2 degrees is fine for the general pattern. For small differences, we must reduce it, and that is our next goal.

Second, physics. In the simulation, air in and air out agree within 0.1 percent. For the AI, we compared two versions, with and without a physics loss. This loss penalises the model when air appears or disappears. The result is a trade-off. The physics became better, but the airspeed error grew from 0.11 to 0.43. So we kept the model without it. Balancing the two losses is the next improvement.

## 06 Framework to apply
Target: 60 seconds

These steps are not only for this bus. We see them as a framework.

For any closed space, we describe the space, simulate the air, train and test the model, and then place a few sensors. The steps stay the same. The model must be trained again for each new space.

From here, we see two directions. The first is other spaces, for example train cabins, offices or classrooms. We have not tested these yet.

The second is control. Today, an air conditioner reacts to the air near its own sensor. With a virtual sensor, it could react to the air near the passengers. For the bus, we start with advice: the system suggests, and staff decide. Automatic control comes later, and only after testing.

## 07 Demo: the bus cabin
Target: 65 seconds

Now let me show you the demo. This is the cabin. Blue is 18 degrees, and red is 28. The air is not the same from front to rear, or from floor to ceiling.

We put our results into a web page. You can try it now: scan the code. Choose a zone, click the map, and read the temperature and the airspeed. You can also compare the AI with the simulation.

The AI map is a full-field inference: about 1.2 million points in about 0.2 seconds. It includes blocks used in training, so we use it as an illustration. The accuracy on the earlier slide comes only from the held-out test set.

About the scope: training and test come from the same case, and the results are stored. The next step is to test a completely new case, without training again.

## 08 From demo to study
Target: 60 seconds

How can this demo become a real study? On a bus, people are heat sources, and they move. Our model has learned only one seating layout.

So the first step is two new simulations. In the first, six riders sit at the front. In the second, the same six riders are at the rear. Everything else stays the same. Then we know how much the riders change the map.

After that, we see two possible topics. The first is sensor layout. If we have only a few sensors, where should we put them, to get the best map? The second is counting riders with Wi-Fi. If we know how many people are on board, the map may become better.

Sensor layout can start from the simulations we have. Rider counting is only an idea today, and it needs new data and privacy approval.

## 09 Summary and questions
Target: 55 seconds

Let me finish with three points.

First, a virtual sensor can estimate the air where we have no real sensor. Second, on our first bus case, the model cuts the temperature error by more than 60 percent against the baseline, on a held-out test set, and it draws the whole cabin in about 0.2 seconds. The next step is to bring the error below 1.2 degrees. Third, these steps form a framework that can grow to other spaces and to control.

I would like your advice on three things. Can we run the two new bus simulations? Which topic should come first: sensor layout or rider counting? And how accurate must the map be, in degrees, to be useful?

Thank you. I am happy to take your questions.
