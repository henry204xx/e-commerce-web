# E-Commerce Website 
<p align="center">
    <img src="https://github.com/user-attachments/assets/91a1d2ab-f987-4bbf-9773-fe9cb48ca151" width="1000">
</p>

## About <a name="about"></a>

<p align="justify">Nimonspedia is a sophisticated marketplace platform that bridges independent sellers and curious buyers in a vibrant neighborhood lane. Built with pure PHP, vanilla JavaScript, CSS, and React + Node with Express.js framework. The platform serves as a bridge between sellers and buyers, offering curated discoveries, an effortless checkout, and a lively hub.</p>

<br/>

<br/>
<div align="center">
  <h3>Tech Stacks and Languages</h3>

  <p>
    <img src="https://github.com/user-attachments/assets/c2e36193-9d0c-4b91-8012-1e2431293810" alt="HTML" width="250"/>
    <img src="https://github.com/user-attachments/assets/d5f66dce-f292-448a-af3e-3c86e79be095" alt="CSS" width="250"/>
    <img src="https://github.com/user-attachments/assets/a2d56040-b73c-4dd5-b5ca-273ec1844c6e" alt="JavaScript" width="250"/>
    <img src="https://github.com/user-attachments/assets/aa0f83a5-fb8e-4c0c-86b2-35366aca8c38" alt="PHP" width="250"/>
    <img src="https://github.com/user-attachments/assets/9619d754-f563-40a9-b4c4-a14011353a12" alt="PHP" width="250"/>
    <img src="https://github.com/user-attachments/assets/417b18c9-dd22-43bf-918e-40cd41434e81" alt="PHP" width="250"/>
    <img src="https://github.com/user-attachments/assets/a3248225-bb6f-410d-95d7-af8773f290a7" alt="PHP" width="250"/>
    <img src="https://github.com/user-attachments/assets/87c2c9f7-b8ac-42fa-94b8-45554200b4cc" alt="PHP" width="250"/>
  </p>
</div>


 <p align="center">
    <br />
    <a href="https://docs.google.com/document/d/1yRob_lVkXaBSFNj49sAJUPy2ErAn7Smg7SrJkUjiaDM/edit?tab=t.0#heading=h.p65340pdgnna">Requirements</a>
    ·
    <a href="https://github.com/Labpro-22/milestone-1-tugas-besar-if-3110-web-based-development-k02-02/releases/">Releases</a>
    ·
    <a href="https://github.com/Labpro-22/milestone-1-tugas-besar-if-3110-web-based-development-k02-02/blob/main/LICENSE">License</a>
</p>

<br/>

## How to Run

### Requirements
- Git (2.39+) to clone the repository
- Docker Engine 24+ / Docker Desktop 4.25+ with at least 4 GB RAM allocated
- Docker Compose v2 plugin (or `docker-compose` 1.29+) to orchestrate the services
- Optional: PHP 8.3+, Composer 2+, and PostgreSQL 14+ if you prefer to run the stack without Docker
- Node
- React
- Express.js
- Vite

## Dependencies

- **Backend (Composer, bundled)**: `vlucas/phpdotenv`, `ezyang/htmlpurifier`
- **Frontend (CDN)**: `Quill 1.3.6` for rich text editing
- **Container Images**: `php:8.3-fpm-alpine`, `nginx:stable-alpine`, `httpd:2.4-alpine`

<br/>

### Installations and Running the Application
1. Clone this repo
   ```bash
   git clone https://github.com/Labpro-22/milestone-1-tugas-besar-if-3110-web-based-development-k02-02.git
   ```

2. Navigate to the cloned repository.
   ```bash
   cd milestone-1-tugas-besar-if-3110-web-based-development-k02-02
   ```
   
3. To run the program with docker, do this first:
   ```bash
   cp .env.example .env
   ```

   Then, do:
   ```bash
   docker compose up --build -d

   # or

   docker-compose up --build -d
   ```

4. Access the website on:
   ```bash
   http://localhost
   ```

5. Accessing db (dev only)
   ```bash
   docker exec -it milestone-1-tugas-besar-if-3110-web-based-development-k02-02_db_1 psql -U reze -d awsoutage2025
   ```

<br/>

> [!IMPORTANT]
> Make sure to install all dependencies first and docker are successfully built

<br/>

## Snapshots
1. Login Page (Buyer & Seller)
- Before click login page:<br/>
<p align="center">
    <img src="https://github.com/user-attachments/assets/0faab9bd-c285-4a34-ae61-9affd509a33e"
    width="1000">
</p>
- After click login page:<br/>
<p align="center">
    <img src="https://github.com/user-attachments/assets/e0341fe2-1a3e-43a6-98c1-14468370eb9c"
    width="1000">
</p>
<br/>
2. Register Page (Buyer & Seller)
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/e2b9931b-73e8-401a-8222-10a0f9b1594f"width="1000">
</p>
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/f0087f78-e2de-434d-b72f-b9aa84307377"width="1000">
</p>
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/b20bddbb-a39f-470a-861b-5e2569b5dbef"width="1000">
</p>
- Buyer account:
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/2f9c309b-4b0a-4881-ac64-9c062d464373"width="1000">
</p>
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/c4bd654d-1ac0-47a1-8dd6-f1aceaacf014"width="1000">
</p>
<br/>
3. Product Discovery/Home Page (Buyer)
<br/>For guest user: <p align="center">
    <img src="https://github.com/user-attachments/assets/a6919b65-81ae-4fd5-aa14-8fd048a2f459"width="1000">
</p>
<br/>Buyer
<br/>Empty product available: <p align="center">
    <img src="https://github.com/user-attachments/assets/f15264c9-774d-4934-9041-89998e9f0fa2"width="1000">
</p>
<br/>Product available: <p align="center">
    <img src="https://github.com/user-attachments/assets/c95ebf3a-a367-4814-8a4e-31031b447685"width="1000">
</p>
<br/>Search product: <p align="center">
    <img src="https://github.com/user-attachments/assets/b9603ee0-7170-4bf4-9ea2-38bd30ded90a"width="1000">
</p>
<br/>Sort product: <p align="center">
    <img src="https://github.com/user-attachments/assets/53677db8-567f-46fb-82e7-f9d0709d4b42"width="1000">
</p>
<br/>Notification add to cart: <p align="center">
    <img src="https://github.com/user-attachments/assets/8f503d1e-1c78-4357-9253-6a42faecf989"width="1000">
</p>
<br/>Balance: <p align="center">
    <img src="https://github.com/user-attachments/assets/397128c1-3883-4737-9913-0b0a2181899a"width="1000">
</p>
<br/>Pagination(Max 12 products): <p align="center">
    <img src="https://github.com/user-attachments/assets/ba2d29d7-1e72-4910-9e39-4368c4dc1a83"width="1000">
</p>
<br/>
4. Detail Product Page (Buyer)
<br/>For guest user: <p align="center">
    <img src="https://github.com/user-attachments/assets/1e396e85-8063-4611-90ec-a80dde9c31cc"width="1000">
</p>
<br/>Buyer: <p align="center">
    <img src="https://github.com/user-attachments/assets/f5f13e88-254d-4333-bb1f-062dd174bb43"width="1000">
</p> 
<br/>
5. Detail Store Page (Buyer & Seller)
<br/>For guest user: <p align="center">
    <img src="https://github.com/user-attachments/assets/8e276c7e-c76c-44a2-91a0-86ecadf6bdc8"width="1000">
</p> 
<br/>Buyer: <p align="center">
    <img src="https://github.com/user-attachments/assets/2f17e363-b393-4225-b9a0-3180642f6cf8"width="1000">
</p> 
<br/>Seller (Edit Store): <p align="center">
    <img src="https://github.com/user-attachments/assets/f6abdce6-0050-4ce2-9370-517e297a1655"width="1000">
</p> 
<br/>
6. Shopping Cart Page (Buyer)
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/1e07fb53-035a-4f9d-a5ea-8a8659002ebd"width="1000">
</p> 
<br/>Validation delete buying the product: <p align="center">
    <img src="https://github.com/user-attachments/assets/3cc4d4cb-ce57-4c23-b4b7-be395e93efc1"width="1000">
</p> 
<br/>
7. Checkout Page (Buyer)
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/0e556d70-3a0b-46b2-8778-c42e984610fc"width="1000">
</p>
<br/>Paying process: <p align="center">
    <img src="https://github.com/user-attachments/assets/a8f9e6b5-d4ea-485b-8ddc-07819a62f0ae"width="1000">
</p>
<br/>Confirm checkout: <p align="center">
    <img src="https://github.com/user-attachments/assets/57556fd3-87d3-4675-b65e-3cfbddf97431"width="1000">
</p>
<br/>Notification checkout: <p align="center">
    <img src="https://github.com/user-attachments/assets/8ea39e92-d0c1-4ec7-a572-2e215387165c"width="1000">
</p>
<br/>Error: <p align="center">
    <img src="https://github.com/user-attachments/assets/d2f226e9-b665-4861-b327-291b2a917a93"width="1000">
</p>
<br/>
8. Order History Page (Buyer)
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/3cd18ab7-8293-4b62-bb13-d28c179f2ebd"width="1000">
</p>
<br/>Detail order: <p align="center">
    <img src="https://github.com/user-attachments/assets/36c4ca21-6429-42f3-a8fb-a611d09eddf9" width="300" style="vertical-align: top;">
    <img src="https://github.com/user-attachments/assets/a444089c-d491-4ecd-9e2c-c09799202991" width="300" style="vertical-align: top;">
</p>
<br/>Accepted: <p align="center">
    <img src="https://github.com/user-attachments/assets/3b0c9121-bd98-49aa-bda7-44c6104bcea0"width="1000">
</p>
<br/>Being sent: <p align="center">
    <img src="https://github.com/user-attachments/assets/49554e2e-d4aa-4699-b478-d4c4cf5ae115"width="1000">
</p>
<br/>Confirmation: <p align="center">
    <img src="https://github.com/user-attachments/assets/8845e241-c4da-4a9a-a8a1-c12a6428a068"width="500">
</p>
<br/>Validation received/rejected: <p align="center">
    <img src="https://github.com/user-attachments/assets/b80d6ff7-e9df-4eb0-8328-93ba5e48bba2"width="300">
</p>
<br/>Received: <p align="center">
    <img src="https://github.com/user-attachments/assets/3ce9439d-f488-4724-8dd7-9d2d22f37da8"width="1000">
</p>
<br/>Rejected: <p align="center">
    <img src="https://github.com/user-attachments/assets/ba64c788-852a-43cb-8336-a529d82056af"width="500">
</p>
<br/>
9. Profile Page (Buyer)<br/>
- Before going to profile page
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/15c878c6-2962-4750-8674-bb707ea577a4"width="500">
</p>
- Content of profile page
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/28386947-13c1-4a0c-999a-2ac4a711375b"width="1000">
</p>
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/6eafc8eb-07ff-48c9-ad7f-2283bdc82cd2"width="1000">
</p>
<br/>
10. Dashboard Page (Seller)
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/1b33a7aa-5cb1-4a3d-9fbd-63676fc8465e"width="1000">
</p>
<br/>After adding products: <p align="center">
    <img src="https://github.com/user-attachments/assets/dfc06a00-e65b-4346-9aef-91d542678598"width="1000">
</p>
<br/>
11. Product Management (Seller)
<br/>Finish adding product: <p align="center">
    <img src="https://github.com/user-attachments/assets/bb0fe697-d7ea-45cf-821c-2fd9a84c6268"width="1000">
</p>
<br/>Sort by category: <p align="center">
    <img src="https://github.com/user-attachments/assets/185a74c6-9363-48eb-9c71-410da93d5cbb"width="1000">
</p>
<br/>Dropdown sort: <p align="center">
    <img src="https://github.com/user-attachments/assets/d00f3a99-edab-4fae-a691-fca4ec211051"width="1000">
</p>
<br/>Sort by price: <p align="center">
    <img src="https://github.com/user-attachments/assets/79dc1fee-e8c3-4fa3-bcdf-3316ac3cf414"width="1000">
</p>
<br/>Sort by stock: <p align="center">
    <img src="https://github.com/user-attachments/assets/a1c03fcd-3efa-41d9-b908-6987991b4378"width="1000">
</p>
<br/>Search product: <p align="center">
    <img src="https://github.com/user-attachments/assets/a46456a5-097f-4cf1-b5a4-58ecd22e5bfd"width="1000">
</p>
<br/>Pagination: <p align="center">
    <img src="https://github.com/user-attachments/assets/13a15905-5629-421b-ac2a-b7c41dee315a"width="1000">
</p>
<br/>
12. Add Product Page (Seller)
<br/>Dropdown category: <p align="center">
    <img src="https://github.com/user-attachments/assets/ffc62ea4-4356-4d44-9fd8-339e31cf5b0e"width="1000">
</p>
<br/>Error adding product: <p align="center">
    <img src="https://github.com/user-attachments/assets/ff6ed24a-3030-400b-b33f-1ca0970939c6"width="1000">
</p>
<br/>Add product: <p align="center">
    <img src="https://github.com/user-attachments/assets/aefbc66c-f9e9-46c7-bd2d-34c617b96ddf"width="1000">
</p>
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/1ad01375-6bb0-4f91-ab70-8db754ec7913"width="1000">
</p>
<br/>Notification: <p align="center">
    <img src="https://github.com/user-attachments/assets/9050fd25-c269-4d6b-a13b-5c1709276bd0"width="1000">
</p>
<br/>
13. Edit Product Page (Seller)
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/42db9515-537f-4f26-a944-67dba2d11fd0"width="1000">
</p>
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/169cbec7-b0c4-4460-9f63-724d14a2f853"width="1000">
</p>
<br/>Validation: <p align="center">
    <img src="https://github.com/user-attachments/assets/e658e526-7a7b-47ef-9b18-df03fd341c9f"width="1000">
</p>
<br/>Notification: <p align="center">
    <img src="https://github.com/user-attachments/assets/5fec3068-d35c-4e3f-b5c5-574aaaf267a7"width="1000">
</p>
<br/>Delete product: <p align="center">
    <img src="https://github.com/user-attachments/assets/3187e108-2014-4bf4-a6f0-57513df3f8c8"width="1000">
</p>
<br/>
14. Order Management Page (Seller)
<br/>Empty order: <p align="center">
    <img src="https://github.com/user-attachments/assets/29962c66-381e-4235-a0fe-213665bd9898"width="1000">
</p>
<br/>Order: <p align="center">
    <img src="https://github.com/user-attachments/assets/a931a519-7727-4abb-8a79-d3a285c3d150"width="1000">
</p>
<br/>Detail: <p align="center">
    <img src="https://github.com/user-attachments/assets/2165c0e6-5ef4-43df-83cf-4a826d780faf"width="300" style="vertical-align: top;">
    <img src="https://github.com/user-attachments/assets/509a6278-97ca-4e8e-9b72-e681dd3c9eee"width="300" style="vertical-align: top;">
</p>
<br/>Validation reject: <p align="center">
    <img src="https://github.com/user-attachments/assets/8aa3d20f-7a43-4f22-ae29-4cf100e34af1"width="1000">
</p>
<br/>Validation accept: <p align="center">
    <img src="https://github.com/user-attachments/assets/b1c5af69-7350-42c3-8464-57d13c1b68ed"width="1000">
</p>
<br/>Notification accept: <p align="center">
    <img src="https://github.com/user-attachments/assets/8a4f7ebd-0949-46e1-87e7-dd32f6ef48c9"width="1000">
</p>
<br/>Estimated time arrival: <p align="center">
    <img src="https://github.com/user-attachments/assets/3fc6c355-2687-4e0d-b25e-35fe42a7e65e"width="1000">
</p>
<br/>Sent: <p align="center">
    <img src="https://github.com/user-attachments/assets/89b35d0e-f448-45bb-b74f-a9a955433971"width="1000">
</p>
<br/>Received: <p align="center">
    <img src="https://github.com/user-attachments/assets/971218d7-b55b-4ef8-abb3-f7946313fd1a"width="1000">
</p>
<br/>Rejected: <p align="center">
    <img src="https://github.com/user-attachments/assets/86a4cbf8-a81b-42c3-8dad-61cfed4db1b3"width="1000">
</p>
<br/>Pagination(hover on means more orders): <p align="center">
    <img src="https://github.com/user-attachments/assets/f0469bb9-3637-4d85-9b16-84b74a599749"width="1000">
</p>
<br/>
404 Not Found
<br/><p align="center">
    <img src="https://github.com/user-attachments/assets/e913a1e7-6f4f-4120-bc9b-3bcf69b11afe"width="1000">
</p>
<br/>Auction Page<p align="center">
    <img src="https://github.com/user-attachments/assets/a0e7d332-404f-4332-84af-c15cdedd311b"width="1000">
</p>
<br/>Auction List Page<p align="center">
    <img src="https://github.com/user-attachments/assets/a0e7d332-404f-4332-84af-c15cdedd311b"width="1000">
</p>
<br/>Auction Detail Page<p align="center">
    <img src="https://github.com/user-attachments/assets/f2b81a44-079c-4868-98e1-ec05cf30535b"width="1000">
</p>
<br/>Auction Detail Page<p align="center">
    <img src="https://github.com/user-attachments/assets/f2b81a44-079c-4868-98e1-ec05cf30535b"width="1000">
</p>
<br/>Chat Page<p align="center">
    <img src="https://github.com/user-attachments/assets/dc721d70-e8e6-4baf-8fac-048f308cb62d"width="1000">
</p>
<br/>Admin Login Page<p align="center">
    <img src="https://github.com/user-attachments/assets/e86ffc7f-fb80-488d-9597-1eb3d1f399e9"width="1000">
</p>
<br/>Admin Dashboard<p align="center">
    <img src="https://github.com/user-attachments/assets/8d9c25a2-95f9-4420-8994-6e60efbe5c6e"width="1000">
</p>

## Contributor

Clarissa Nethania Tambunan  
Nayaka Ghana Subrata  
Henry Filberto Shenelo  
Ziyan Agil Nur Ramadhan  

</div>


<br/>
<br/>

<p align="center">
    <img src="https://github.com/user-attachments/assets/7557bcfd-f8cd-4e43-bffe-5e80f9a7e0e3" width="250">
</p>

 <div align="center">
 Nimonspedia • © 2025 • All Rights Reserved
 </div>
