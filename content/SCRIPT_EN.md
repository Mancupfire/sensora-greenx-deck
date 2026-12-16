# Speaker script

Target: 10 minutes. The text is spoken by the presenter and shown in the notes panel.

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
Target: 50 seconds

We could add more sensors. But every sensor costs money to install and maintain. And we cannot hang a sensor in the middle of the aisle.

So we use a virtual sensor. It is a model that estimates the air at a place where there is no real sensor.

We have three objectives. First, estimate temperature and airflow at any point in the cabin. Second, check how accurate this is, and whether it follows the physics. Third, build a framework that we can use for other spaces, and for control.

In this talk, I will show you what we have done for the first two, and our plan for the third.

## 04 Method 1: how it works
Target: 65 seconds

Here is the method, in four steps.

First, we simulate the air with computational fluid dynamics, or CFD. It solves the physics of air and heat. For one bus case, it gives us about 1.2 million points.

Second, we hide parts of the cabin. We cut the cabin into blocks of about half a metre. The AI model learns from 70 percent of the blocks. The other blocks are hidden from it, and we use them to choose and to test the model.

Third, the model, called PN, fills in the whole cabin. We give it the air-conditioning conditions and a position. It gives back the temperature and the airflow at that position. The full map takes about 0.2 seconds.

Fourth, a few real sensors will correct the map. This step is planned. There are no sensors on the bus yet.

## 05 Method 2: key results
Target: 80 seconds

So, does it work? Let me show you two key results.

The first is accuracy. We tested only on the hidden blocks, so these are places the model had never seen. A simple estimate, filling in from the nearest known points, is wrong by 3.3 degrees on average. Our model is wrong by 1.2 degrees. So the error is less than half. For airspeed, the result is similar: 0.11 against 0.28 metres per second.

But 1.2 degrees is still large. It is about the same as the difference between the driver and the middle door. So we can see the general pattern, but we cannot trust small differences yet. The bright areas show where the error is large.

The second result is physics. In the simulation, the air that enters and the air that leaves agree within 0.1 percent. For the AI model, we also tried to add a rule: air cannot appear or disappear. The rule worked for the physics, but the airspeed became much worse. So we kept the model without it. Finding a better balance is still open.

## 06 Framework to apply
Target: 55 seconds

These steps are not only for this bus. We see them as a framework.

For any closed space, we describe the space, simulate the air, train and test the model, and then place a few sensors. The steps stay the same. The model must be trained again for each new space.

From here, we see two directions. The first is other spaces, for example train cabins, offices or classrooms. We have not tested these yet.

The second is control. Today, an air conditioner reacts to the air near its own sensor. With a virtual sensor, it could react to the air near the passengers. For the bus, we start with advice: the system suggests, and staff decide. Automatic control comes later, and only after testing.

## 07 Demo: the bus cabin
Target: 60 seconds

Now let me show you the demo. This is the cabin. Blue is 18 degrees, and red is 28. You can see that the air is not the same from front to rear, or from floor to ceiling.

We put this into a web page. You can try it now: scan the code on the screen. Choose a zone, click the map, and read the temperature and the airspeed at that point. You can also switch between the simulation and the AI model, and see the error.

Please remember what this is. It is one case: one weather condition and one group of passengers. All the results are stored, so nothing is calculated live. It shows that the method can draw a bus cabin. It does not show how well it works on a new trip.

## 08 From demo to study
Target: 65 seconds

How can this demo become a real study? On a bus, people are heat sources, and they move. Our model has never seen that.

So the first step is two new simulations. In the first, six riders sit at the front. In the second, the same six riders are at the rear. Everything else stays the same. Then we know how much the riders change the map.

After that, we see two possible topics. The first is sensor layout. If we have only a few sensors, where should we put them, to get the best map? The second is counting riders with Wi-Fi. If we know how many people are on board, the map may become better.

Sensor layout can start from the simulations we have. Rider counting is only an idea today, and it needs new data and privacy approval.

## 09 Summary and questions
Target: 45 seconds

Let me finish with three points.

First, a virtual sensor can estimate the air where we have no real sensor. Second, on one bus case, it cuts the error to less than half of a simple estimate, but 1.2 degrees is not good enough yet. Third, the same steps can be used for other spaces and for control.

I would like your advice on three things. Can we run the two new bus simulations? Which topic should come first: sensor layout or rider counting? And how accurate must the map be, in degrees, to be useful?

Thank you. I am happy to take your questions.
